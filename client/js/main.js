const root = document.documentElement;

// Переключение темы

// Модальное окно «Пример отчёта» 
const sampleModal = document.querySelector("#sample-modal");
const sampleOpenBtn = document.querySelector(".demo-btn");
const sampleCloseBtn = document.querySelector(".sample-modal__close");

function toggleSampleModal(isOpen) {
  if (!sampleModal || !sampleOpenBtn) return;
  sampleModal.classList.toggle("is-hidden", !isOpen);
  sampleOpenBtn.classList.toggle("is-hidden", isOpen);
  document.body.classList.toggle("no-scroll", isOpen);
  if (isOpen) {
    sampleModal.scrollTop = 0;
  }
}

if (sampleOpenBtn) {
  sampleOpenBtn.addEventListener("click", () => toggleSampleModal(true));
}

if (sampleCloseBtn) {
  sampleCloseBtn.addEventListener("click", () => toggleSampleModal(false));
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && sampleModal && !sampleModal.classList.contains("is-hidden")) {
    toggleSampleModal(false);
  }
});

// Отправка формы: ниже формы появляется экран загрузки
const analyzeForm = document.querySelector(".form-card");
const loaderSection = document.querySelector("#loader");

if (analyzeForm && loaderSection) {
  analyzeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    analyzeForm.classList.add("is-loading");
    loaderSection.classList.remove("is-hidden");
    loaderSection.scrollIntoView({ behavior: "smooth", block: "start" });

    // Тут надо подключение дашборда к js
  });
}

// Нужно переключение при нажатии "Загрузить пдф" с текстбокса на дропбокс