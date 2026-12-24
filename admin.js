
(() => {
  const cfg = window.OS_GURIS_CONFIG || {};

  const client = window.supabase && cfg.supabaseUrl && cfg.supabaseKey && !cfg.supabaseKey.includes("COLE_SUA")
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey)
    : null;

  const $ = id => document.getElementById(id);

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  const msg = (text, error = false) => {
    $("admin-message").textContent = text;
    $("admin-message").style.color = error ? "#ff9baf" : "#83c6ff";
  };

  if (!client) {
    $("login-message").textContent =
      "Configure a Publishable Key no arquivo config.js antes de entrar.";
    return;
  }

  async function verifyAndShow() {
    try {
      const { data: { user }, error: userError } =
        await client.auth.getUser();

      if (userError || !user) {
        $("login-box").hidden = false;
        $("dashboard").hidden = true;
        return;
      }

      const { data: admin, error } = await client
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error || !admin) {
        $("login-message").textContent =
          "Erro de autorização: " +
          (error?.message || "Cadastro de administrador não encontrado.");
        return;
      }

      $("login-box").hidden = true;
      $("dashboard").hidden = false;

      await Promise.all([
        loadProfiles(),
        loadMedia(),
        loadSettings()
      ]);

    } catch (err) {
      $("login-message").textContent =
        "Erro ao verificar administrador: " + err.message;
    }
  }

  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    $("login-message").textContent = "Entrando...";

    try {
      const { error } = await client.auth.signInWithPassword({
        email: $("email").value.trim(),
        password: $("password").value
      });

      if (error) {
        $("login-message").textContent =
          "Erro no login: " + error.message;
        return;
      }

      $("login-message").textContent =
        "Login realizado! Verificando administrador...";

      await verifyAndShow();

    } catch (err) {
      $("login-message").textContent =
        "Erro inesperado: " + err.message;
    }
  });

  $("logout").addEventListener("click", async () => {
    await client.auth.signOut();
    location.reload();
  });

  async function loadProfiles() {
    const { data, error } = await client
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      msg("Erro ao carregar perfis: " + error.message, true);
      return;
    }

    $("profiles-admin").innerHTML = data.length
      ? data.map(p => `
        <div class="admin-row">
          <span>
            <b>${esc(p.display_name)}</b> ·
            ${p.is_published ? "publicado" : "rascunho"}
          </span>
          <span>
            <button data-edit="${p.id}">Editar</button>
            <button class="danger" data-delete-profile="${p.id}">Excluir</button>
          </span>
        </div>
      `).join("")
      : '<p class="empty">Nenhum perfil cadastrado.</p>';

    $("profiles-admin").querySelectorAll("[data-edit]")
      .forEach(b => b.onclick = () =>
        editProfile(data.find(p => p.id === b.dataset.edit))
      );

    $("profiles-admin").querySelectorAll("[data-delete-profile]")
      .forEach(b => b.onclick = () =>
        deleteProfile(b.dataset.deleteProfile)
      );
  }

  function editProfile(p) {
    if (!p) return;

    $("profile-id").value = p.id;
    $("display-name").value = p.display_name;
    $("nickname").value = p.nickname || "";
    $("slug").value = p.slug;
    $("bio").value = p.bio || "";
    $("profile-published").checked = p.is_published;

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  $("clear-profile").onclick = () => {
    $("profile-form").reset();
    $("profile-id").value = "";
  };

  $("profile-form").addEventListener("submit", async e => {
    e.preventDefault();
    msg("Salvando perfil...");

    try {
      const id = $("profile-id").value;
      let avatar_path = null;
      const file = $("avatar").files[0];

      if (file) {
        if (file.size > 50 * 1024 * 1024) {
          msg("A foto ultrapassa 50 MB.", true);
          return;
        }

        const path = `avatars/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

        const up = await client.storage
          .from("guris-media")
          .upload(path, file, { upsert: false });

        if (up.error) {
          msg("Erro ao enviar foto: " + up.error.message, true);
          return;
        }

        avatar_path = path;
      }

      const row = {
        display_name: $("display-name").value.trim(),
        nickname: $("nickname").value.trim() || null,
        slug: $("slug").value.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-"),
        bio: $("bio").value.trim() || null,
        is_published: $("profile-published").checked
      };

      if (avatar_path) row.avatar_path = avatar_path;

      const result = id
        ? await client.from("profiles").update(row).eq("id", id)
        : await client.from("profiles").insert(row);

      if (result.error) {
        msg("Erro ao salvar: " + result.error.message, true);
        return;
      }

      $("profile-form").reset();
      $("profile-id").value = "";
      msg("Perfil salvo!");
      await loadProfiles();

    } catch (err) {
      msg("Erro inesperado: " + err.message, true);
    }
  });

  async function deleteProfile(id) {
    if (!confirm("Excluir este perfil?")) return;

    const { error } = await client
      .from("profiles")
      .delete()
      .eq("id", id);

    if (error) {
      msg("Erro ao excluir perfil: " + error.message, true);
    } else {
      msg("Perfil excluído.");
      await loadProfiles();
    }
  }

  async function loadMedia() {
    const { data, error } = await client
      .from("media")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      msg("Erro ao carregar galeria: " + error.message, true);
      return;
    }

    $("media-admin").innerHTML = data.length
      ? data.map(m => `
        <div class="admin-row">
          <span>
            ${esc(m.title || m.media_type)} ·
            ${m.is_published ? "publicado" : "rascunho"}
          </span>
          <button class="danger" data-delete-media="${m.id}">Excluir</button>
        </div>
      `).join("")
      : '<p class="empty">Nenhum arquivo enviado.</p>';

    $("media-admin").querySelectorAll("[data-delete-media]")
      .forEach(b => b.onclick = () =>
        deleteMedia(b.dataset.deleteMedia)
      );
  }

  $("media-form").addEventListener("submit", async e => {
    e.preventDefault();

    const file = $("media-file").files[0];
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      msg("O arquivo ultrapassa 50 MB.", true);
      return;
    }

    try {
      msg("Enviando arquivo...");

      const path = `gallery/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

      const up = await client.storage
        .from("guris-media")
        .upload(path, file);

      if (up.error) {
        msg("Erro no envio: " + up.error.message, true);
        return;
      }

      const media_type = file.type.startsWith("video/")
        ? "video"
        : "image";

      const { error } = await client.from("media").insert({
        title: $("media-title").value.trim() || null,
        description: $("media-description").value.trim() || null,
        media_type,
        file_path: path,
        is_published: $("media-published").checked
      });

      if (error) {
        msg("Arquivo enviado, mas não foi possível registrar na galeria: " + error.message, true);
        return;
      }

      $("media-form").reset();
      $("media-published").checked = true;
      msg("Arquivo enviado à galeria!");
      await loadMedia();

    } catch (err) {
      msg("Erro inesperado: " + err.message, true);
    }
  });

  async function deleteMedia(id) {
    if (!confirm("Excluir este registro da galeria?")) return;

    const { data } = await client
      .from("media")
      .select("file_path")
      .eq("id", id)
      .single();

    if (data?.file_path) {
      await client.storage
        .from("guris-media")
        .remove([data.file_path]);
    }

    const { error } = await client
      .from("media")
      .delete()
      .eq("id", id);

    if (error) {
      msg("Erro ao excluir arquivo: " + error.message, true);
    } else {
      msg("Registro excluído.");
      await loadMedia();
    }
  }

  async function loadSettings() {
    const { data, error } = await client
      .from("site_settings")
      .select("*");

    if (error) {
      msg("Erro ao carregar personalização: " + error.message, true);
      return;
    }

    if (!data) return;

    const map = Object.fromEntries(
      data.map(x => [x.setting_key, x.setting_value])
    );

    if (map.theme) {
      $("accent").value = map.theme.accent || "#168bff";
      $("background-color").value =
        map.theme.background || "#061326";
    }

    if (map.subtitle) {
      $("site-subtitle").value = map.subtitle.text || "";
    }
  }

  $("settings-form").addEventListener("submit", async e => {
    e.preventDefault();

    const rows = [
      {
        setting_key: "theme",
        setting_value: {
          accent: $("accent").value,
          background: $("background-color").value
        }
      },
      {
        setting_key: "subtitle",
        setting_value: {
          text: $("site-subtitle").value
        }
      }
    ];

    const { error } = await client
      .from("site_settings")
      .upsert(rows, { onConflict: "setting_key" });

    if (error) {
      msg("Erro ao salvar visual: " + error.message, true);
    } else {
      msg("Personalização salva! Atualize a página pública para ver.");
    }
  });

  verifyAndShow();
})();
