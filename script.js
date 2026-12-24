
(() => {
  const cfg = window.OS_GURIS_CONFIG || {};
  const client = window.supabase && cfg.supabaseUrl && cfg.supabaseKey
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey)
    : null;

  const $ = (selector) => document.querySelector(selector);

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  }[c]));

  const profilesBox = $(".member-grid");
  const galleryBox = $(".gallery-grid");
  const videoBox = $(".video-box");

  function publicUrl(path) {
    if (!path) return "";
    return client.storage.from("guris-media").getPublicUrl(path).data.publicUrl;
  }

  async function loadProfiles() {
    const { data, error } = await client
      .from("profiles")
      .select("*")
      .eq("is_published", true)
      .order("created_at", { ascending: false });

    if (error) {
      profilesBox.innerHTML = "<p>Não foi possível carregar os perfis.</p>";
      console.error("Perfis:", error);
      return;
    }

    profilesBox.innerHTML = data.length ? data.map(p => {
      const avatar = p.avatar_path
        ? `<img src="${esc(publicUrl(p.avatar_path))}" alt="${esc(p.display_name)}" style="width:100%;height:100px;object-fit:cover">`
        : `<div class="avatar-placeholder">★</div>`;

      return `
        <article class="member-card">
          ${avatar}
          <h3>${esc(p.display_name)}</h3>
          ${p.nickname ? `<small>${esc(p.nickname)}</small>` : ""}
          <p>${esc(p.bio || "")}</p>
          <span class="member-tag">MEMBER</span>
        </article>
      `;
    }).join("") : "<p>Nenhum perfil publicado ainda.</p>";
  }

  async function loadMedia() {
    const { data, error } = await client
      .from("media")
      .select("*")
      .eq("is_published", true)
      .order("created_at", { ascending: false });

    if (error) {
      galleryBox.innerHTML = "<p>Não foi possível carregar a galeria.</p>";
      console.error("Galeria:", error);
      return;
    }

    galleryBox.innerHTML = data.length ? data.map(m => {
      const url = esc(publicUrl(m.file_path));

      const content = m.media_type === "video"
        ? `<video src="${url}" controls style="width:100%;max-height:260px"></video>`
        : `<img src="${url}" alt="${esc(m.title || "Foto dos Guris")}" style="width:100%;aspect-ratio:4/3;object-fit:cover">`;

      return `
        <div class="gallery-item">
          ${content}
          <b>${esc(m.title || "OS GURIS")}</b>
          <small>${esc(m.description || "")}</small>
        </div>
      `;
    }).join("") : "<p>Nenhuma publicação na galeria ainda.</p>";

    if (videoBox) {
      videoBox.hidden = !data.some(m => m.media_type === "video");
    }
  }

  async function loadSettings() {
    const { data, error } = await client
      .from("site_settings")
      .select("*");

    if (error) {
      console.error("Personalização:", error);
      return;
    }

    const settings = Object.fromEntries(
      data.map(item => [item.setting_key, item.setting_value])
    );

    if (settings.theme) {
      document.documentElement.style.setProperty(
        "--blue", settings.theme.accent || "#5da9ff"
      );
      document.documentElement.style.setProperty(
        "--bg", settings.theme.background || "#050b16"
      );
    }

    if (settings.subtitle?.text) {
      const tagline = $(".tagline");
      if (tagline) tagline.textContent = settings.subtitle.text;
    }
  }

  async function start() {
    if (!client) {
      console.error("Supabase não foi configurado.");
      return;
    }

    await Promise.all([
      loadProfiles(),
      loadMedia(),
      loadSettings()
    ]);
  }

  start();
})();
