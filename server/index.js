import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import { PDFParse } from 'pdf-parse';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } }); // лимит 5MB на PDF
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

app.use(cors());
app.use(express.json());

// Проверка статуса сервера при открытии в браузере
app.get('/', (req, res) => {
  res.json({ status: 'OK', message: 'AI Resume & Portfolio Analyzer API is running' });
});

// Вспомогательная функция для запросов к GitHub API
async function fetchGitHubData(username) {
  const headers = {
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'AI-Portfolio-Analyzer'
  };
  if (process.env.GITHUB_TOKEN) {
    headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const userRes = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers });
  if (!userRes.ok) {
    if (userRes.status === 404) throw new Error('Пользователь GitHub не найден');
    throw new Error(`Ошибка GitHub API: ${userRes.status}`);
  }
  const userData = await userRes.json();

  const reposRes = await fetch(
    `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=10`,
    { headers }
  );
  const reposData = reposRes.ok ? await reposRes.json() : [];

  const formattedRepos = reposData
    .filter((repo) => !repo.fork)
    .slice(0, 6)
    .map((repo) => ({
      name: repo.name,
      description: repo.description || 'Без описания',
      language: repo.language || 'Не указан',
      stars: repo.stargazers_count,
      hasHomepage: Boolean(repo.homepage),
      updatedAt: repo.updated_at
    }));

  return {
    profile: {
      username: userData.login,
      name: userData.name || userData.login,
      bio: userData.bio || '',
      avatarUrl: userData.avatar_url,
      publicRepos: userData.public_repos,
      followers: userData.followers
    },
    repos: formattedRepos
  };
}

// Схема строгого JSON-ответа от Gemini (совпадает с ТЗ фронтенда)
const analysisSchema = {
  type: Type.OBJECT,
  properties: {
    overallScore: { type: Type.INTEGER, description: 'Общий балл готовности от 0 до 100' },
    verdict: { type: Type.STRING, description: 'Краткий экспертный вердикт на русском языке (1-2 предложения)' },
    metrics: {
      type: Type.OBJECT,
      properties: {
        githubQuality: { type: Type.INTEGER, description: 'Качество GitHub и кодовой базы (0-100)' },
        resumeClarity: { type: Type.INTEGER, description: 'Оформление и сила резюме (0-100)' },
        projectComplexity: { type: Type.INTEGER, description: 'Сложность и глубина проектов (0-100)' },
        goalAlignment: { type: Type.INTEGER, description: 'Соответствие выбранной цели (0-100)' }
      },
      required: ['githubQuality', 'resumeClarity', 'projectComplexity', 'goalAlignment']
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3-4 конкретные сильные стороны кандидата'
    },
    improvements: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3-4 конкретные точки роста'
    },
    repositories: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          language: { type: Type.STRING },
          aiFeedback: { type: Type.STRING, description: 'Конкретный разбор репозитория и совет по улучшению' }
        },
        required: ['name', 'language', 'aiFeedback']
      }
    },
    actionPlan: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '4-5 пошаговых практических действий на ближайшие 2 недели'
    }
  },
  required: ['overallScore', 'verdict', 'metrics', 'strengths', 'improvements', 'repositories', 'actionPlan']
};

// Автоматический фолбэк по цепочке моделей
async function generateWithRetry(prompt) {
  const models = [
    'gemini-4-carbon',
    'gemini-4-hydrogen',
    'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
    'gemini-2.5-pro'
  ];

  for (let i = 0; i < models.length; i++) {
    try {
      return await ai.models.generateContent({
        model: models[i],
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: analysisSchema,
          temperature: 0.4
        }
      });
    } catch (err) {
      if (i < models.length - 1) {
        console.warn(`Модель ${models[i]} не сработала (${err.status || 'ошибка'}), пробуем ${models[i + 1]}...`);
        continue;
      }
      throw err;
    }
  }
}

// Главный эндпоинт анализа
app.post('/api/analyze', upload.single('resumeFile'), async (req, res) => {
  try {
    const { githubUsername, goal = 'admission', resumeText = '' } = req.body;

    if (!githubUsername || !githubUsername.trim()) {
      return res.status(400).json({ error: 'Укажите GitHub username' });
    }

    // 1. Извлекаем текст резюме (из PDF или текстового поля)
    let finalResumeText = resumeText.trim();
    if (req.file) {
      const parser = new PDFParse({ data: req.file.buffer });
      const pdfData = await parser.getText();
      finalResumeText = pdfData.text.trim();
    }

    if (!finalResumeText) {
      finalResumeText = 'Резюме не предоставлено — оценивай преимущественно на основе GitHub-профиля.';
    }

    // 2. Собираем данные с GitHub
    const githubData = await fetchGitHubData(githubUsername.trim());

    // 3. Формируем промпт под цель пользователя
    const goalContext =
      goal === 'internship'
        ? 'поиск первой стажировки или Junior-позиции в IT-компании (оценивай коммерческую применимость стека, чистоту Git, наличие деплоев и понятных README)'
        : 'поступление в зарубежный университет на специальность Computer Science и подача на технические гранты (оценивай фундаментальность проектов, алгоритмическую базу, инициативность и глубину погружения в технологии)';

    const prompt = `
Ты — строгий, но конструктивный технический ментор и член приёмной комиссии / технический рекрутер.
Проанализируй профиль кандидата, чья цель: ${goalContext}.

Данные GitHub-профиля:
${JSON.stringify(githubData, null, 2)}

Текст резюме кандидата:
${finalResumeText}

Выдай объективную, честную оценку без лести, с конкретными техническими рекомендациями на русском языке.
`;

    // 4. Запрос к Gemini API со структурированным выводом
    const response = await generateWithRetry(prompt);
    const aiResult = JSON.parse(response.text);

    // 5. Возвращаем объединенный ответ фронтенду
    return res.json({
      profile: githubData.profile,
      ...aiResult
    });
  } catch (error) {
    console.error('Ошибка анализа:', error.message);
    return res.status(500).json({ error: error.message || 'Внутренняя ошибка сервера' });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});