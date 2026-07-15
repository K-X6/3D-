import './styles.css';

const app = document.querySelector('#app');

app.innerHTML = `
  <main class="app-shell">
    <section class="scene-host" aria-label="3D 城市热力可视化">
      <div class="loading-panel">正在准备 3D 城市...</div>
    </section>
  </main>
`;
