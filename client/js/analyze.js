const API_URL = "http://127.0.0.1:3001/api/analyze"

const textRadio = document.querySelector('#resume-text');
const pdfRadio = document.querySelector('#resume-pdf');
const textPanel = document.querySelector('.resume-box__panel--text');
const pdfPanel = document.querySelector('.resume-box__panel--pdf');
const fileinput = document.querySelector('#resume-file');
const dropzoneTitle = document.querySelector('.file-dropzone__title');

function switchResumeMode() {
    if (!textPanel || !pdfPanel || !pdfRadio) return;

    if (pdfRadio.checked) {
        textPanel.classList.add('is-hidden');
        pdfPanel.classList.remove('is-hidden');
   } else {
    textPanel.classList.remove('is-hidden');
    pdfPanel.classList.add('is-hidden');
   }
}

if (textRadio && pdfRadio) {
    textRadio.addEventListener('change', switchResumeMode)
    pdfRadio.addEventListener('change', switchResumeMode)
}

if (fileinput && dropzoneTitle) {
    fileinput.addEventListener('change', () => {
        if (fileinput.isDefaultNamespace.length > 0) {
            dropzoneTitle.textContent = 'Выбран файл: ${fileInput.files[0].name}';
        } else {
            dropzoneTitle.textContent = 'Перетащите PDF сюда или выберите файл'
        }
    });
}


// Block 2 otrisovka dashboard
const dashboardSection = document.querySelector('#dashboard');

function getScoreLevel(score) {
    if (score >= 75 ) return 'high';
    if (score >= 50) return 'medium';
    return 'low';
}

function renderDashboard(data) {
    if (!dashboardSection) return;

    // 1) profile card GIT
    const avatar = dashboardSection.querySelector('.profile-card__avatar');
    const name = dashboardSection.querySelector('.profile-card__name');
    const nick = dashboardSection.querySelector('.profile-card__nick');
    const reposCount = dashboardSection.querySelector('.profile-card__repos');

    avatar.src = data.profile.avatarUrl;
    avatar.alt = 'Аватар ${data.profile.username}';
    name.textContent = data.profile.name;
    nick.textContent = 'github.com/${data.profile.username}';
    reposCount.textContent = 'Репозиториев: ${data.profile.publicRepos}';

    // 2) score, progress status badge
    const scorePoints = dashboardSection.querySelector('.score-ring__points');
    const scoreSvg = dashboardSection.querySelector('.score-ring__svg');
    const scoreCircle = dashboardSection.querySelector('.score-ring__value');
    const statusBadge = dashboardSection.querySelector('.status-badge');

    const level = getScoreLevel(data.overallScore);
    scorePoints.textContent = data.overallScore;
    scoreCircle.style.setProperty('--score', data.overallScore);
    scoreSvg.className = 'score-ring__svg score-ring__svg--${level}';

    statusBadge.className = 'status-badge status-badge--${level}';
    statusBadge.textContent =
        level === 'high' ? 'Отличный уровень' : level === 'medium' ? 'Средний уровень' : 'Нужна доработка';
    

        // 3) Вердикт ИИ и 4 шкалы метрик
    dashboardSection.querySelector('.verdict-card__text').textContent = data.verdict;

    const metricValues = [
        data.metrics.githubQuality,
        data.metrics.resumeClarity,
        data.metrics.projectComplexity,
        data.metrics.goalAlignment,
    ];

    const metricRows = dashboardSection.querySelectorAll('.metric-row');
    metricRows.forEach((row, index) => {
        const val = metricValues[index];
        const rowLevel = getScoreLevel(val);

        const valueEl = row.querySelector('.metric-row__value');
        const fillEl = row.querySelector('.metric-row__fill');

        valueEl.textContent = val;
        valueEl.className = `metric-row__value metric-row__value--${rowLevel}`;

        fillEl.style.setProperty('--value', `${val}%`);
        fillEl.className = `metric-row__fill metric-row__fill--${rowLevel}`;
    });

    // 4) Сильные стороны и точки роста
    const strengthsList = dashboardSection.querySelector('.insights-card__list--strengths');
    strengthsList.innerHTML = data.strengths
        .map((item) => `<li class="insights-card__item">${item}</li>`)
        .join('');

    const improvementsList = dashboardSection.querySelector('.insights-card__list--improvements');
    improvementsList.innerHTML = data.improvements
        .map((item) => `<li class="insights-card__item">${item}</li>`)
        .join('');

    // 5) Проверенные репозитории
    const reposGrid = dashboardSection.querySelector('.repos-grid');
    reposGrid.innerHTML = data.repositories
        .map(
        (repo) => `
        <li>
            <article class="repo-card">
            <div class="repo-card__head">
                <h3 class="repo-card__name">${repo.name}</h3>
                <span class="status-badge status-badge--high">AI</span>
            </div>
            <p class="repo-card__lang">${repo.language}</p>
            <p class="repo-card__tip">${repo.aiFeedback}</p>
            </article>
        </li>
        `
        )
        .join('');

    // 6) План на 2 недели
    const planList = dashboardSection.querySelector('.plan-card__list');
    planList.innerHTML = data.actionPlan
        .map(
        (step, index) => `
        <li class="plan-card__item">
            <input class="plan-card__checkbox visually-hidden" type="checkbox" id="user-step-${index}" />
            <label class="plan-card__label" for="user-step-${index}">${step}</label>
        </li>
        `
        )
        .join('');

}


// block 3 POST BACK 

const form = document.querySelector('.form-card');
const loader = document.querySelector('#loader');
const restartBtn = document.querySelector('.restart-btn');

if (form && loader) {

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        dashboardSection.classList.add('is-hidden');

        const formData = new FormData(form);

        if (pdfRadio && pdfRadio.checked) {
            formData.delete('resume-text');
        } else {
            formData.delete('resume-file');
        }

        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                body: formData,
            });
            
            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || 'Ошибка при анализе профиля');
            }

            //data screen loader dashboard
            renderDashboard(result);
            loader.classList.add('is-hidden');
            dashboardSection.classList.remove('is-hidden');
            dashboardSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (error) {
            console.error('Ошибка: ', error);
            loader.classList.add('is-hidden');
            alert(error.message);
        } finally {
            form.classList.remove('is-loading');
        }

        });
 }

if (restartBtn) {
    restartBtn.addEventListener('click', () => {

        dashboardSection.classList.add('is-hidden');
        from.reset();
        switchResumeMode();
        if (dropzoneTitle) {
            dropzoneTitle.textContent = 'Перетащите PDF сюда или выберите файл';
        }
        document.querySelector('#form-screen').scrollIntoView({ behavior: 'smooth'});
    });
}