// OS GURIS: pequenos detalhes de interação (sem precisar configurar nada).
document.title = "OS GURIS // Internet Underground";
document.querySelectorAll('a[href^="#"]').forEach(link => {
  link.addEventListener('click', () => {
    const target = document.querySelector(link.getAttribute('href'));
    if (target) target.setAttribute('tabindex', '-1');
  });
});
