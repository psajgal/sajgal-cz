(function () {
  /* ---------- What can be edited ---------- */
  var TABS = [
    { id: "fashion", label: "Selected fashion", kind: "photos", cap: "Show name" },
    { id: "shows", label: "All shows", kind: "entries" },
    { id: "editorial", label: "Editorial", kind: "photos", cap: "Caption" },
    { id: "personal", label: "Personal work", kind: "photos", cap: "Caption" },
    { id: "brands", label: "Commercial", kind: "entries" },
    { id: "videos", label: "Video page", kind: "reels" },
    { id: "landing", label: "Home", kind: "videos", max: 12 },
    { id: "deliveries", label: "Deliveries", kind: "deliveries" },
    { id: "menu", label: "Home menu", kind: "menu", hide: true },
    { id: "seo", label: "SEO", kind: "seo" }
  ];
  var PAGES = [
    { key: "home", label: "Home", url: "/" },
    { key: "fashion-shows", label: "Fashion shows (selected work)", url: "/fashion-shows" },
    { key: "fashion", label: "All shows", url: "/fashion" },
    { key: "editorial", label: "Editorial", url: "/editorial" },
    { key: "personal", label: "Personal work", url: "/personal" },
    { key: "commercial", label: "Commercial", url: "/commercial" },
    { key: "video", label: "Video", url: "/video" },
    { key: "contact", label: "Contact", url: "/contact" }
  ];
  // Used when a title or description is left blank. Keep in step with build.mjs.
  var DEFAULTS = {
    "home": ["Petr Šajgal – Fashion photographer", "Czech fashion photographer. Runway, backstage and editorial photography from Mercedes-Benz Prague Fashion Week, Berlin Fashion Week and designer shows."],
    "fashion-shows": ["Fashion show photography – selected work | Petr Šajgal", "Selected runway and backstage photography from Prague Fashion Week, Berlin Fashion Week and designer shows, by Czech fashion photographer Petr Šajgal."],
    "fashion": ["All fashion shows – runway photo archive | Petr Šajgal", "Every fashion show photographed by Petr Šajgal, from Prague to Berlin Fashion Week and designer shows. Open a show for its full set of runway photos."],
    "editorial": ["Fashion editorial photography | Petr Šajgal", "Fashion editorials by Czech photographer Petr Šajgal, shot with designers, models and magazines."],
    "personal": ["Personal photography projects | Petr Šajgal", "Personal work by Czech photographer Petr Šajgal: projects made outside of commissions."],
    "commercial": ["Commercial and campaign photography | Petr Šajgal", "Commercial photography by Petr Šajgal for brands including Kamera, Kido Collective and Converse."],
    "video": ["Fashion video – reels and runway films | Petr Šajgal", "Fashion video by Czech photographer and videographer Petr Šajgal: runway reels and backstage films from Prague Fashion Week, Berlin Fashion Week and magazine work."],
    "contact": ["Contact – Petr Šajgal, fashion photographer", "Get in touch with Czech fashion photographer Petr Šajgal for runway coverage, editorials and commissions. Email info@sajgal.cz."]
  };
  // Shows and brands are the same kind of thing: a page with its own photos, text and web address.
  var ENT = {
    shows: { base: "/fashion", noun: "show", Noun: "Show", plural: "shows", all: "All shows", dir: "images/shows/", tail: "fashion show photos",
      placeholder: "New show, e.g. Berlin Fashion Week AW26", namePh: "e.g. Berlin Fashion Week AW26",
      descNote: "Two or three sentences about the show: who, where, what the collection was about. This text is what helps the page rank. A blank line starts a new paragraph.",
      listHint: "Drag to reorder: the first show appears first on /fashion. Shows without photos stay hidden from visitors and from Google." },
    brands: { base: "/commercial", noun: "brand", Noun: "Brand", plural: "brands", all: "All brands", dir: "images/brands/", tail: "commercial photography",
      placeholder: "New brand, e.g. Converse", namePh: "e.g. Converse",
      descNote: "A few sentences about the project: what the brand is, what you shot, where it ran. Shown on the brand page and helps it rank. A blank line starts a new paragraph.",
      listHint: "Drag to reorder: the first brand appears first on /commercial. Brands without photos stay hidden from visitors and from Google." }
  };
  var KEY = "sajgal-admin", MAX_EDGE = 2200, THUMB_EDGE = 1000, MAX_VIDEO_MB = 25;
  var $ = function (s) { return document.querySelector(s); };
  var cfg = null, tab = "fashion", state = {}, shas = {}, dirty = {}, uid = 0, replacing = null;
  var WB = "draft", D = { loaded: false, ahead: 0, behind: 0, files: [], head: "", main: "" }, pv = { state: "", timer: null }, view = "text", lay = null, layoutSort = [], layBackup = [], draftN = 0, phoneFor = null, editing = null, deletedSlugs = { shows: [], brands: [] }, sortGrid = null, sortList = null, seoRefresh = [], layoutFile = {}, layoutSha = null, layoutDirty = {}, apMode = "desktop", msrc = null;

  try { cfg = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}

  function meta(id) { return TABS.filter(function (c) { return c.id === id; })[0]; }
  function h(tag, props, kids) {
    var e = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === false || v == null) return;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.slice(0, 2) === "on") e[k] = v;
      else e.setAttribute(k, v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }

  /* ---------- GitHub API ---------- */
  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json" }, opts.headers || {});
    opts.cache = "no-store"; /* GitHub lets browsers cache API answers for a minute, which made the draft state look stale */
    return fetch("https://api.github.com/repos/" + cfg.repo + path, opts);
  }
  function b64FromText(t) {
    var bytes = new TextEncoder().encode(t), s = "";
    bytes.forEach(function (b) { s += String.fromCharCode(b); });
    return btoa(s);
  }
  function textFromB64(b) {
    var s = atob(b.replace(/\n/g, "")), bytes = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function blobToB64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(",")[1]); };
      r.onerror = rej; r.readAsDataURL(blob);
    });
  }
  function put(path, contentB64, message, sha) {
    var body = { message: message, content: contentB64, branch: WB };
    if (sha) body.sha = sha;
    return api("/contents/" + path.split("/").map(encodeURIComponent).join("/"), { method: "PUT", body: JSON.stringify(body) })
      .then(function (r) {
        if (!r.ok) return r.json().then(function (j) { throw new Error(j.message || r.status); });
        return r.json();
      });
  }

  /* ---------- Data shapes ---------- */
  function photoItem(p) {
    return { id: ++uid, src: p.image || "", thumb: p.thumb || "", caption: p.caption || "", alt: p.alt || "", w: p.w, h: p.h, row: p.row, cols: p.cols, stack: p.stack, al: p.al, ar: p.ar, fx: p.fx, fy: p.fy, z: p.z, col: p.col };
  }
  function videoItem(p) { return { id: ++uid, src: p.video || "", mobile: p.mobile || "", poster: p.poster || "" }; }
  function showModel(s) {
    return {
      key: ++uid, slug: s.slug || "", origSlug: s.slug || "", title: s.title || "", summary: s.summary || "", website: s.website || "", article: s.article || "", articleLabel: s.articleLabel || "", event: s.event || "", designer: s.designer || "",
      date: s.date || "", location: s.location || "", description: s.description || "", seoTitle: s.seoTitle || "",
      seoDescription: s.seoDescription || "", hidden: s.hidden === true, layout: s.layout || null, cover: s.cover || "", photos: (s.photos || []).filter(function (p) { return p.image; }).map(photoItem)
    };
  }
  var MENU = [["fashion-shows", "Fashion shows", "/fashion-shows"], ["editorial", "Editorial", "/editorial"], ["commercial", "Commercial", "/commercial"], ["video", "Video", "/video"], ["personal", "Personal work", "/personal"]];
  function parseMenu(list) {
    var out = [], seen = {};
    list.forEach(function (m) { var d = m && MENU.filter(function (x) { return x[0] === m.id; })[0]; if (d && !seen[d[0]]) { seen[d[0]] = 1; out.push({ key: d[0], label: d[1], url: d[2], hidden: m.hidden === true, unpub: m.unpublished === true }); } });
    MENU.forEach(function (d) { if (!seen[d[0]]) out.push({ key: d[0], label: d[1], url: d[2], hidden: false, unpub: false }); });
    return out;
  }
  function parse(id, data) {
    var k = meta(id).kind;
    if (k === "seo") return { site: Object.assign({}, data.site || {}), pages: Object.assign({}, data.pages || {}) };
    var list = Array.isArray(data) ? data : [];
    if (k === "menu") return parseMenu(list);
    if (k === "entries") return list.filter(function (s) { return s && s.slug; }).map(showModel);
    if (k === "videos") return list.filter(function (p) { return p.video; }).map(videoItem);
    if (k === "reels") return list.filter(function (v) { return v && v.ig; }).map(function (v) { return { id: ++uid, ig: v.ig || "", title: v.title || "", date: v.date || "", thumb: v.thumb || "", client: v.client || "", role: v.role || "", text: v.text || "", article: v.article || "", articleLabel: v.articleLabel || "", video: v.video || "" }; });
    return list.filter(function (p) { return p.image; }).map(photoItem);
  }
  function outPhoto(p) {
    var o = { image: p.src };
    if (p.thumb) o.thumb = p.thumb;
    o.caption = p.caption;
    if (p.alt && p.alt.trim()) o.alt = p.alt.trim();
    if (p.w && p.h) { o.w = p.w; o.h = p.h; }
    if (p.col != null && p.row == null) o.col = p.col;
    if (p.row != null) { o.row = p.row; if (p.cols) o.cols = p.cols; if (p.stack) o.stack = true; if (p.al) o.al = p.al; }
    if (p.ar) { o.ar = p.ar; if (p.fx != null && p.fx !== 50) o.fx = p.fx; if (p.fy != null && p.fy !== 50) o.fy = p.fy; if (p.z > 1) o.z = p.z; }
    return o;
  }
  function serialize(id) {
    var k = meta(id).kind, s = state[id];
    if (k === "seo") {
      var pages = {};
      Object.keys(s.pages).forEach(function (key) {
        var o = {};
        ["title", "description"].forEach(function (f) { if ((s.pages[key][f] || "").trim()) o[f] = s.pages[key][f].trim(); });
        if (Object.keys(o).length) pages[key] = o;
      });
      return { site: s.site, pages: pages };
    }
    if (k === "entries") {
      return s.map(function (x) {
        var base = { slug: x.slug, title: x.title.trim() };
        if (id === "brands") { base.summary = x.summary.trim(); if ((x.website || "").trim()) base.website = x.website.trim(); }
        else { base.event = x.event.trim(); base.designer = x.designer.trim(); }
        base.date = x.date.trim();
        if (id === "shows") base.location = x.location.trim();
        if ((x.article || "").trim()) { base.article = x.article.trim(); if ((x.articleLabel || "").trim()) base.articleLabel = x.articleLabel.trim(); }
        base.description = x.description.trim(); base.seoTitle = x.seoTitle.trim(); base.seoDescription = x.seoDescription.trim();
        base.cover = x.cover; base.photos = x.photos.map(outPhoto);
        if (x.layout && Object.keys(x.layout).length) base.layout = x.layout;
        if (x.hidden) base.hidden = true;
        return base;
      });
    }
    if (k === "reels") return s.map(function (v) { var o = { title: v.title.trim(), date: v.date, thumb: v.thumb }; if (v.ig) o.ig = v.ig; if (v.video) o.video = v.video; ["client", "role", "text", "article", "articleLabel"].forEach(function (k) { var x = String(v[k] || "").trim(); if (x) o[k] = x; }); return o; });
    if (k === "menu") return s.map(function (m) { var o = { id: m.key }; if (m.hidden || m.unpub) o.hidden = true; if (m.unpub) o.unpublished = true; return o; });
    if (k === "videos") return s.map(function (p) { var o = { video: p.src }; if (p.mobile) o.mobile = p.mobile; if (p.poster) o.poster = p.poster; return o; });
    return s.map(outPhoto);
  }

  /* ---------- Load / save ---------- */
  function load(id) {
    return api("/contents/data/" + id + ".json?ref=" + encodeURIComponent(WB)).then(function (r) {
      if (r.status === 404) { shas[id] = null; state[id] = parse(id, meta(id).kind === "seo" ? {} : []); return; }
      if (!r.ok) throw new Error(r.status === 401 ? "The token was rejected. Reconnect with a new one." : "Could not load " + id + " (" + r.status + ").");
      return r.json().then(function (j) { shas[id] = j.sha; state[id] = parse(id, JSON.parse(textFromB64(j.content))); });
    });
  }
  function loadLayoutFile() {
    return api("/contents/data/layout.json?ref=" + encodeURIComponent(WB)).then(function (r) {
      if (r.status === 404) { layoutSha = null; layoutFile = {}; return; }
      if (!r.ok) throw new Error("Could not load the photo layout settings (" + r.status + ").");
      return r.json().then(function (j) { layoutSha = j.sha; try { layoutFile = JSON.parse(textFromB64(j.content)) || {}; } catch (e) { layoutFile = {}; } });
    });
  }
  function filesToUpload(id) {
    var out = [], lists = [];
    if (meta(id).kind === "entries") lists = state[id].map(function (s) { return s.photos; });
    else if (meta(id).kind !== "seo") lists = [state[id]];
    lists.forEach(function (l) {
      l.forEach(function (p) {
        if (p.blob) out.push({ path: p.src, blob: p.blob, item: p, key: "blob" });
        if (p.thumbBlob) out.push({ path: p.thumb, blob: p.thumbBlob, item: p, key: "thumbBlob" });
        if (p.posterBlob) out.push({ path: p.poster, blob: p.posterBlob, item: p, key: "posterBlob" });
        if (p.videoBlob) out.push({ path: p.video, blob: p.videoBlob, item: p, key: "videoBlob" });
        if (p.mobileBlob) out.push({ path: p.mobile, blob: p.mobileBlob, item: p, key: "mobileBlob" });
      });
    });
    if (id === "seo" && state.seo.ogBlob) out.push({ path: state.seo.site.ogImage, blob: state.seo.ogBlob, item: state.seo, key: "ogBlob" });
    return out;
  }
  function validate(id) {
    if (meta(id).kind === "reels") { for (var q = 0; q < state[id].length; q++) if (!state[id][q].video && !igParse(state[id][q].ig)) return "One video has neither a video file nor a valid Instagram link."; return ""; }
    if (meta(id).kind !== "entries") return "";
    var seen = {}, E = ENT[id];
    for (var i = 0; i < state[id].length; i++) {
      var s = state[id][i];
      if (!s.title.trim()) return "A " + E.noun + " has no name. Open it and add one.";
      if (!s.slug) return "“" + s.title + "” has no web address.";
      if (seen[s.slug]) return "Two " + E.plural + " share the address " + E.base + "/" + s.slug + ". Change one.";
      seen[s.slug] = 1;
    }
    return "";
  }
  function redirectLines(id) {
    var lines = [], b = ENT[id].base;
    state[id].forEach(function (s) { if (s.origSlug && s.origSlug !== s.slug) lines.push(b + "/" + s.origSlug + " " + b + "/" + s.slug + " 301"); });
    deletedSlugs[id].forEach(function (sl) { lines.push(b + "/" + sl + " " + b + " 301"); });
    return lines;
  }
  function addRedirects(lines) {
    if (!lines.length) return Promise.resolve();
    return api("/contents/redirects.txt?ref=" + encodeURIComponent(WB)).then(function (r) {
      if (r.status === 404) return { sha: null, text: "" };
      if (!r.ok) throw new Error("redirects.txt " + r.status);
      return r.json().then(function (j) { return { sha: j.sha, text: textFromB64(j.content) }; });
    }).then(function (cur) {
      var add = lines.filter(function (l) { return cur.text.indexOf(l) === -1; });
      if (!add.length) return;
      var text = cur.text.replace(/\s*$/, "\n") + add.join("\n") + "\n";
      return put("redirects.txt", b64FromText(text), "Add redirects for changed addresses", cur.sha);
    });
  }
  function save() {
    var id = tab, btn = $("#save"), bad = validate(id);
    if (bad) { setStatus(bad, true); return; }
    btn.disabled = true; setStatus("Saving…"); saving = true; renderDraft();
    var files = filesToUpload(id), chain = Promise.resolve(), lines = meta(id).kind === "entries" ? redirectLines(id) : [];
    files.forEach(function (f, n) {
      chain = chain.then(function () {
        setStatus("Uploading file " + (n + 1) + " of " + files.length + "…");
        if (mediaPhotos) {
          if (!mediaCfg()) throw new Error("Photos are stored on Cloudflare. Open Cloudflare login (top right) and enter the upload address and password first.");
          return mediaCall("/asset?key=" + encodeURIComponent(f.path.replace(/^\//, "")), { method: "PUT", body: f.blob }).then(function () { delete f.item[f.key]; });
        }
        return blobToB64(f.blob).then(function (b) { return put(f.path.replace(/^\//, ""), b, "Add " + f.path.split("/").pop()); })
          .then(function () { delete f.item[f.key]; });
      });
    });
    chain.then(function () {
      setStatus("Saving…");
      var json = JSON.stringify(serialize(id), null, 2) + "\n";
      return put("data/" + id + ".json", b64FromText(json), "Update " + id, shas[id]);
    }).then(function (j) {
      shas[id] = j.content.sha; dirty[id] = false;
      var lp = layoutDirty[id] ? put("data/layout.json", b64FromText(JSON.stringify(layoutFile, null, 2) + "\n"), "Update photo layout", layoutSha).then(function (r) { layoutSha = r.content.sha; layoutDirty[id] = false; }) : Promise.resolve();
      var mp = id === "landing" && dirty.menu ? put("data/menu.json", b64FromText(JSON.stringify(serialize("menu"), null, 2) + "\n"), "Update home menu", shas.menu).then(function (r) { shas.menu = r.content.sha; dirty.menu = false; }) : Promise.resolve();
      return lp.then(function () { return mp; }).then(function () { return addRedirects(lines); }).then(function () {
        if (meta(id).kind === "entries") { state[id].forEach(function (s) { s.origSlug = s.slug; }); deletedSlugs[id] = []; }
      });
    }).then(function () {
      var dels = pendingVidDel.splice(0);
      if (id !== "videos" || !dels.length || !mediaCfg()) return;
      var still = {}; (state.videos || []).forEach(function (v) { if (v.video) still[mediaKeyOf(v.video)] = 1; });
      return Promise.all(dels.filter(function (k) { return !still[k]; }).map(function (k) { return mediaCall("/file?key=" + encodeURIComponent(k), { method: "DELETE" }).catch(function () {}); }));
    }).then(function () {
      saving = false; noteMsg = ""; setStatus("Saved to the draft.");
      layout(); refreshSave(); refreshDraft(); [2500, 7000].forEach(function (ms) { setTimeout(refreshDraft, ms); });
    }).catch(function (e) {
      setStatus(String(e.message || e).indexOf("does not match") > -1
        ? "The site changed elsewhere. Reload this page and try again." : "Could not save: " + (e.message || e), true);
      btn.disabled = false; saving = false; renderDraft();
    });
  }

  /* ---------- Files ---------- */
  function slug(s) {
    return String(s).replace(/\.[^.]+$/, "").normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "file";
  }
  function stamp() { return Date.now().toString(36) + (uid++ % 100); }
  function scaled(bmp, edge, q) {
    var k = Math.min(1, edge / Math.max(bmp.width, bmp.height));
    var c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise(function (res) { c.toBlob(function (blob) { res({ blob: blob, w: c.width, h: c.height }); }, "image/jpeg", q); });
  }
  function shrink(file) {
    return createImageBitmap(file).then(function (bmp) {
      return scaled(bmp, MAX_EDGE, 0.88).then(function (full) {
        if (Math.max(full.w, full.h) <= THUMB_EDGE) return { blob: full.blob, w: full.w, h: full.h, thumb: null };
        return scaled(bmp, THUMB_EDGE, 0.8).then(function (t) { return { blob: full.blob, w: full.w, h: full.h, thumb: t.blob }; });
      });
    });
  }
  function cropOg(file) {
    return createImageBitmap(file).then(function (bmp) {
      var c = document.createElement("canvas"); c.width = 1200; c.height = 630;
      var k = Math.max(1200 / bmp.width, 630 / bmp.height), w = bmp.width * k, hh = bmp.height * k;
      c.getContext("2d").drawImage(bmp, (1200 - w) / 2, (630 - hh) * 0.3, w, hh);
      return new Promise(function (res) { c.toBlob(res, "image/jpeg", 0.85); });
    });
  }
  function posterOf(blob) {
    return new Promise(function (res) {
      var v = document.createElement("video"), url = URL.createObjectURL(blob), done = false;
      function finish(b) { if (done) return; done = true; URL.revokeObjectURL(url); res(b); }
      v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
      v.onloadeddata = function () { v.currentTime = Math.min(1.5, (v.duration || 2) / 2); };
      v.onseeked = function () {
        var k = Math.min(1, 1920 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement("canvas");
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        c.toBlob(finish, "image/jpeg", 0.9);
      };
      v.onerror = function () { finish(null); };
      setTimeout(function () { finish(null); }, 10000);
    });
  }
  function curItems() { return editing ? editing.photos : state[tab]; }
  function curDir() { return editing ? ENT[tab].dir + (editing.slug || "new") : "images/" + tab; }
  function addPhotos(files) {
    var list = curItems(), dir = curDir(), t = tab;
    var imgs = Array.prototype.filter.call(files, function (f) { return /^image\/(jpeg|png|webp)$/.test(f.type); });
    if (!imgs.length) { setStatus("Use JPG, PNG or WebP files.", true); return; }
    setStatus("Preparing " + imgs.length + " photo" + (imgs.length > 1 ? "s" : "") + "…");
    Promise.all(imgs.map(function (f) {
      return shrink(f).then(function (r) {
        var name = slug(f.name) + "-" + stamp();
        var p = { id: ++uid, src: "/" + dir + "/" + name + ".jpg", thumb: r.thumb ? "/" + dir + "/" + name + "-" + THUMB_EDGE + ".jpg" : "", caption: "", alt: "", w: r.w, h: r.h, blob: r.blob, thumbBlob: r.thumb || undefined, preview: URL.createObjectURL(r.blob) };
        return p;
      });
    })).then(function (made) {
      made.forEach(function (p) { list.push(p); });
      lay = null;
      dirty[t] = true; setStatus("");
      if (t === tab) renderGrid(); refreshSave();
    }).catch(function () { setStatus("One of the files could not be read.", true); });
  }
  function checkVideo(f, big) {
    if (!/^video\/(mp4|webm)$/.test(f.type)) return "Use MP4 or WebM files.";
    if (!big && f.size > MAX_VIDEO_MB * 1048576) return f.name + " is " + Math.round(f.size / 1048576) + " MB. Export it under " + MAX_VIDEO_MB + " MB first (see the export settings above).";
    return "";
  }
  /* ---------- Large videos: Cloudflare R2 through the upload Worker (hard storage limit lives in the Worker) ---------- */
  var MKEY = "sajgal-admin-media", pendingVidDel = [];
  // Photos live in R2 once data/media.json says {photos:true}; mediaBase is the public address of the bucket.
  var mediaPhotos = false, mediaBase = "";
  function loadMediaJson() {
    return api("/contents/data/media.json?ref=" + encodeURIComponent(WB)).then(function (r) {
      if (!r.ok) return;
      return r.json().then(function (j) { var d = {}; try { d = JSON.parse(textFromB64(j.content)); } catch (e) {} mediaBase = String((d && d.base) || "").replace(/\/+$/, ""); mediaPhotos = !!(d && d.photos === true && mediaBase); });
    }).catch(function () {});
  }
  // Where the admin can show a file that is stored with the site (a path like /images/shows/x/01.jpg).
  function rawUrl(p) { return mediaPhotos ? mediaBase + p : "https://raw.githubusercontent.com/" + cfg.repo + "/" + WB + p; }
  function mediaCfg() { try { var c = JSON.parse(localStorage.getItem(MKEY) || "null"); return c && c.url && c.secret ? c : null; } catch (e) { return null; } }
  function mediaCall(path, opts) {
    var c = mediaCfg(); if (!c) return Promise.reject(new Error("Large-video uploads are not set up."));
    opts = opts || {}; opts.headers = Object.assign({ Authorization: "Bearer " + c.secret }, opts.headers || {});
    return fetch(c.url.replace(/\/+$/, "") + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || ("Upload service answered " + r.status)); return j; });
    });
  }
  function mb(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(2) + " GB" : Math.round(n / 1048576) + " MB"; }
  function bigUpload(file, progress) {
    return mediaCall("/upload/start", { method: "POST", body: JSON.stringify({ name: file.name, size: file.size, type: file.type || (/\.webm$/i.test(file.name) ? "video/webm" : "video/mp4") }) }).then(function (s) {
      var parts = [], n = 0, off = 0, ps = s.partSize || 10485760;
      function next() {
        if (off >= file.size) return mediaCall("/upload/complete", { method: "POST", body: JSON.stringify({ uploadId: s.uploadId, parts: parts }) });
        var chunk = file.slice(off, off + ps); n++;
        function send(tries) {
          return mediaCall("/upload/part?uploadId=" + encodeURIComponent(s.uploadId) + "&n=" + n, { method: "PUT", body: chunk }).catch(function (e) {
            if (tries < 2) return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return send(tries + 1); });
            throw e;
          });
        }
        return send(0).then(function (p) { parts.push(p); off += chunk.size; progress(Math.min(100, Math.round(off / file.size * 100))); return next(); });
      }
      return next().catch(function (e) { mediaCall("/upload/abort", { method: "POST", body: JSON.stringify({ uploadId: s.uploadId }) }).catch(function () {}); throw e; });
    });
  }
  function mediaKeyOf(u) { var m = /^\/?r2\/(video\/[^?#]+)$/.exec(String(u || "")); return m ? m[1] : ""; }
  // The site needs to know the public address of the big-video storage: data/media.json {base}. Kept in step with the Worker.
  var mediaBaseSeen = null;
  function ensureMediaBase(base) {
    base = String(base || "").replace(/\/+$/, "");
    if (!base || mediaBaseSeen === base) return Promise.resolve();
    return api("/contents/data/media.json?ref=" + encodeURIComponent(WB)).then(function (r) {
      if (r.status === 404) return { sha: null, base: "", data: {} };
      if (!r.ok) throw new Error("Could not read the storage address (" + r.status + ").");
      return r.json().then(function (j) { var d = {}; try { d = JSON.parse(textFromB64(j.content)); } catch (e) {} return { sha: j.sha, base: String((d && d.base) || ""), data: d || {} }; });
    }).then(function (cur) {
      if (cur.base === base) { mediaBaseSeen = base; return; }
      return put("data/media.json", b64FromText(JSON.stringify(Object.assign({}, cur.data, { base: base }), null, 2) + "\n"), "Set storage address", cur.sha).then(function () { mediaBaseSeen = base; if (mediaPhotos) mediaBase = base; refreshDraft(); });
    });
  }
  function newVideo(f) {
    var base = slug(f.name) + "-" + stamp();
    return posterOf(f).then(function (pb) {
      return { src: "/videos/" + base + (f.type === "video/webm" ? ".webm" : ".mp4"), blob: f, preview: URL.createObjectURL(f), poster: pb ? "/images/home/" + base + ".jpg" : "", posterBlob: pb || undefined, posterPreview: pb ? URL.createObjectURL(pb) : "" };
    });
  }
  function addVideos(files, m) {
    var list = state[tab], room = m.max - list.length;
    if (room <= 0) { setStatus("The home page can rotate up to " + m.max + " videos. Remove one first, or use Replace on a video.", true); return; }
    var err = "", ok = [];
    Array.prototype.slice.call(files, 0, room).forEach(function (f) { var e = checkVideo(f); if (e) err = e; else ok.push(f); });
    if (!ok.length) { setStatus(err, !!err); return; }
    setStatus("Preparing video…");
    Promise.all(ok.map(newVideo)).then(function (made) {
      made.forEach(function (v) { v.id = ++uid; list.push(v); });
      dirty[tab] = true; renderGrid(); refreshSave(); setStatus(err, !!err);
    });
  }
  function addFiles(files) {
    var m = meta(tab);
    if (m.kind === "videos") addVideos(files, m);
    else if (m.kind === "photos" || editing) addPhotos(files);
  }

  /* ---------- Selected fashion: photos from the shows ---------- */
  function showsRanked() {
    var ss = (state.shows || []).filter(function (s) { return s.photos.some(function (p) { return !p.blob; }); });
    if (ss.length && ss.every(function (s) { return /^\d{4}/.test(s.date || ""); })) ss = ss.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    return ss; // newest first: by date when every show has one, otherwise in the order of the All shows list
  }
  function fashionItem(p, s) { return { id: ++uid, src: p.src, thumb: p.thumb || "", caption: s.title || "", alt: p.alt || "", w: p.w, h: p.h }; }
  function putInFashion(picked, replace) {
    var list = state.fashion, have = {}, added = 0;
    if (replace) list.length = 0;
    list.forEach(function (p) { have[p.src] = 1; });
    picked.forEach(function (x) { if (!have[x.p.src]) { have[x.p.src] = 1; list.push(fashionItem(x.p, x.s)); added++; } });
    lay = null; dirty.fashion = true;
    if (tab === "fashion") { renderGrid(); refreshSave(); }
    setStatus(added + " photo" + (added === 1 ? "" : "s") + (replace ? " now in Selected fashion." : " added to Selected fashion.") + " Save to draft to keep them.");
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // Random photos from every show; newer shows are more likely (and get more photos in "from each show" mode).
  function randomPick(n, perShow) {
    var ss = showsRanked(), out = [];
    var pools = ss.map(function (s) { return { s: s, left: shuffle(s.photos.filter(function (p) { return !p.blob; })), got: 0 }; });
    var rec = function (i) { return 1 / (1 + i * 0.35); };
    if (perShow) {
      pools.forEach(function (pl, i) {
        var k = Math.max(1, Math.round(n * (0.4 + 0.6 * rec(i))));
        pl.left.slice(0, k).forEach(function (p) { out.push({ p: p, s: pl.s }); });
      });
      return out;
    }
    while (out.length < n) {
      var live = pools.map(function (pl, i) { return pl.left.length ? { pl: pl, w: rec(i) / (1 + pl.got) } : null; }).filter(Boolean);
      if (!live.length) break;
      var tot = live.reduce(function (a, x) { return a + x.w; }, 0), r = Math.random() * tot, pick = live[live.length - 1];
      for (var k = 0; k < live.length; k++) { r -= live[k].w; if (r <= 0) { pick = live[k]; break; } }
      out.push({ p: pick.pl.left.shift(), s: pick.pl.s }); pick.pl.got++;
    }
    return out;
  }
  function modal(title, body, actions) {
    var ov = h("div", { class: "pk-over", role: "dialog", "aria-label": title });
    var close = function () { document.removeEventListener("keydown", key); ov.remove(); };
    var key = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", key);
    var panel = h("div", { class: "pk-panel" }, [h("div", { class: "pk-head" }, [h("h2", { text: title }), h("button", { type: "button", class: "link", text: "Close", onclick: close })]), body, h("div", { class: "pk-foot" }, actions(close))]);
    ov.appendChild(panel); ov.onclick = function (e) { if (e.target === ov) close(); };
    document.body.appendChild(ov);
    return close;
  }
  function openFromShows() {
    var ss = showsRanked(), sel = [], have = {};
    state.fashion.forEach(function (p) { have[p.src] = 1; });
    if (!ss.length) { setStatus("No show has saved photos yet.", true); return; }
    var body = h("div", { class: "pk-body" }), count = h("span", { class: "pk-count" }), addBtn;
    function upd() { count.textContent = sel.length ? sel.length + " selected" : "Click photos to select them"; if (addBtn) { addBtn.disabled = !sel.length; addBtn.textContent = sel.length ? "Add " + sel.length + " photo" + (sel.length > 1 ? "s" : "") : "Add photos"; } }
    ss.forEach(function (s) {
      var photos = s.photos.filter(function (p) { return !p.blob; }), grid = h("div", { class: "pk-grid" }), btns = [];
      var sec = h("section", { class: "pk-show" }, [h("div", { class: "pk-sh" }, [h("strong", { text: s.title || s.slug }), h("span", { class: "hint", text: photos.length + " photos" }),
        h("button", { type: "button", class: "link", text: "Select all", onclick: function () { var all = btns.every(function (b) { return b.on; }); btns.forEach(function (b) { if (b.on === all) b.toggle(); }); } })]), grid]);
      photos.forEach(function (p) {
        var item = { p: p, s: s }, b = h("button", { type: "button", class: "pk-ph", "aria-pressed": "false", title: have[p.src] ? "Already in Selected fashion" : "" });
        var im = h("img", { alt: "", loading: "lazy", decoding: "async" }); var u = p.thumb || p.src; im.src = /^(data|blob):/.test(u) ? u : rawUrl(u);
        b.appendChild(im); if (have[p.src]) b.classList.add("had");
        b.on = false;
        b.toggle = function () { b.on = !b.on; b.setAttribute("aria-pressed", String(b.on)); if (b.on) sel.push(item); else sel.splice(sel.indexOf(item), 1); upd(); };
        b.onclick = b.toggle; btns.push(b); grid.appendChild(b);
      });
      body.appendChild(sec);
    });
    modal("Add photos from your shows", body, function (close) {
      addBtn = h("button", { type: "button", class: "btn primary", text: "Add photos", disabled: "", onclick: function () { putInFashion(sel, false); close(); } });
      upd(); return [count, h("button", { type: "button", class: "btn", text: "Cancel", onclick: close }), addBtn];
    });
  }
  function openRandom() {
    var n = h("input", { type: "number", min: "1", max: "300", value: "25", class: "pk-num" }), mode = "total", repl = false;
    function radio(name, opts, cur, set) {
      var wrap = h("div", { class: "seg" });
      opts.forEach(function (o) { wrap.appendChild(h("button", { type: "button", "aria-pressed": String(o[0] === cur), text: o[1], onclick: function () { set(o[0]); Array.prototype.forEach.call(wrap.children, function (b, i) { b.setAttribute("aria-pressed", String(opts[i][0] === o[0])); }); } })); });
      return wrap;
    }
    var body = h("div", { class: "pk-body pk-rand" }, [
      h("p", { text: "Picks random photos from your shows and puts them in Selected fashion. Newer shows (higher in the All shows list) are more likely." }),
      h("label", { class: "fld" }, [h("span", { text: "How many photos" }), n]),
      radio("mode", [["total", "In total"], ["each", "From each show"]], mode, function (v) { mode = v; }),
      h("p", { class: "hint", text: "“From each show” gives every show that many photos, a bit fewer for older shows." }),
      radio("repl", [[false, "Add to the photos already there"], [true, "Replace what is there"]], repl, function (v) { repl = v; })
    ]);
    modal("Random pick", body, function (close) {
      return [h("button", { type: "button", class: "btn", text: "Cancel", onclick: close }), h("button", { type: "button", class: "btn primary", text: "Pick photos", onclick: function () {
        var k = Math.max(1, Math.min(300, parseInt(n.value, 10) || 25)), picked = randomPick(k, mode === "each");
        if (!picked.length) { setStatus("No show has saved photos yet.", true); close(); return; }
        putInFashion(picked, repl); close();
      } })];
    });
  }

  /* ---------- Remove all, and saved galleries (presets) for the photo pages ---------- */
  var presets = [], presetsSha = null;
  function loadPresets() {
    return api("/contents/data/presets.json?ref=" + encodeURIComponent(WB)).then(function (r) {
      if (r.status === 404) { presets = []; presetsSha = null; return; }
      if (!r.ok) throw new Error("Could not load the saved galleries (" + r.status + ").");
      return r.json().then(function (j) { presetsSha = j.sha; try { var d = JSON.parse(textFromB64(j.content)); presets = Array.isArray(d) ? d : []; } catch (e) { presets = []; } });
    });
  }
  function writePresets(msg) {
    var text = JSON.stringify(presets, null, 2) + "\n";
    return put("data/presets.json", b64FromText(text), msg, presetsSha).then(function (j) { presetsSha = j.content.sha; refreshDraft(); }, function (e) {
      if (!/does not match|sha/i.test(String(e.message))) throw e;
      return loadPresets().then(function () { throw new Error("The saved galleries changed in another window. Try again."); });
    });
  }
  function removeAllClick(btn) {
    var list = curItems();
    if (!list.length) { setStatus("There are no photos to remove."); return; }
    if (!btn._armed) {
      btn._armed = true; btn.textContent = "Click again to remove all " + list.length + " photos";
      btn._t = setTimeout(function () { btn._armed = false; btn.textContent = "Remove all"; }, 4500); return;
    }
    clearTimeout(btn._t); btn._armed = false; btn.textContent = "Remove all";
    list.length = 0; lay = null; markDirty(); renderGrid();
    setStatus("All photos removed. Save to draft to keep that." + (tab === "fashion" ? " Saved galleries can bring a gallery back." : ""));
  }
  function currentPreset(name) {
    var photos = state.fashion.filter(function (p) { return !p.blob; }).map(outPhoto), cfgNow = layoutFile.fashion || null;
    var o = { id: "g" + Date.now().toString(36), name: name, saved: new Date().toISOString(), photos: photos };
    if (cfgNow && Object.keys(cfgNow).length) o.layout = JSON.parse(JSON.stringify(cfgNow));
    return o;
  }
  function usePreset(pr) {
    var list = state.fashion;
    list.length = 0; pr.photos.forEach(function (p) { list.push(photoItem(p)); });
    if (pr.layout && Object.keys(pr.layout).length) layoutFile.fashion = JSON.parse(JSON.stringify(pr.layout)); else delete layoutFile.fashion;
    layoutDirty.fashion = true; lay = null; markDirty(); if (tab === "fashion") renderGrid();
    setStatus("Gallery “" + pr.name + "” is in Selected fashion. Save to draft to keep it.");
  }
  function openPresets() {
    var body = h("div", { class: "pk-body pk-pre" }), nameIn = h("input", { type: "text", placeholder: "Name, for example Autumn 2026 picks", maxlength: "60", "aria-label": "Name of the gallery" }), msg = h("span", { class: "msg" });
    var listEl = h("div", { class: "pre-list" }), close;
    function paint() {
      listEl.innerHTML = "";
      if (!presets.length) listEl.appendChild(h("p", { class: "hint", text: "No saved galleries yet." }));
      presets.slice().reverse().forEach(function (pr) {
        var thumbs = h("div", { class: "pre-th" });
        pr.photos.slice(0, 6).forEach(function (p) { var im = h("img", { alt: "", loading: "lazy" }); var u = p.thumb || p.image; im.src = /^(data|blob):/.test(u) ? u : rawUrl(u); thumbs.appendChild(im); });
        var use = h("button", { type: "button", class: "btn", text: "Use this gallery" }), del = h("button", { type: "button", class: "link", text: "Delete" }), ua = false, da = false;
        use.onclick = function () {
          if (state.fashion.length && !ua) { ua = true; use.textContent = "Click again: replaces the current photos"; setTimeout(function () { ua = false; use.textContent = "Use this gallery"; }, 4500); return; }
          usePreset(pr); close();
        };
        del.onclick = function () {
          if (!da) { da = true; del.textContent = "Click again to delete"; setTimeout(function () { da = false; del.textContent = "Delete"; }, 4500); return; }
          presets = presets.filter(function (x) { return x !== pr; }); msg.textContent = "Deleting…";
          writePresets("Delete saved gallery").then(function () { msg.textContent = ""; paint(); }).catch(function (e) { msg.className = "msg err"; msg.textContent = e.message; });
        };
        var date = pr.saved ? new Date(pr.saved).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
        listEl.appendChild(h("div", { class: "pre-row" }, [thumbs, h("div", { class: "pre-info" }, [h("strong", { text: pr.name }), h("span", { class: "hint", text: pr.photos.length + " photos" + (date ? " · saved " + date : "") })]), use, del]));
      });
    }
    var save = h("button", { type: "button", class: "btn primary", text: "Save current gallery", onclick: function () {
      var nm = nameIn.value.trim(), n = state.fashion.filter(function (p) { return !p.blob; }).length;
      if (!nm) { msg.className = "msg err"; msg.textContent = "Give it a name first."; nameIn.focus(); return; }
      if (!n) { msg.className = "msg err"; msg.textContent = "There are no saved photos in Selected fashion to keep."; return; }
      var pr = currentPreset(nm); presets.push(pr); msg.className = "msg"; msg.textContent = "Saving…"; save.disabled = true;
      writePresets("Save gallery: " + nm).then(function () { msg.textContent = "Saved."; nameIn.value = ""; save.disabled = false; paint(); }).catch(function (e) { presets.pop(); save.disabled = false; msg.className = "msg err"; msg.textContent = e.message; });
    } });
    body.appendChild(h("div", { class: "pre-save" }, [h("strong", { text: "Keep the current Selected fashion gallery" }), h("div", { class: "pre-form" }, [nameIn, save]),
      h("p", { class: "hint", text: "Saves the photos and their layout. Photos that are not saved to the draft yet are left out." })]));
    body.appendChild(h("strong", { text: "Saved galleries" })); body.appendChild(listEl); paint();
    close = modal("Saved galleries", body, function (c) { return [msg, h("button", { type: "button", class: "btn", text: "Close", onclick: c })]; });
  }

  /* ---------- UI helpers ---------- */
  function setStatus(t, err) { var s = $("#status"); s.textContent = t; s.className = "msg" + (err ? " err" : ""); }
  function refreshSave() { $("#save").disabled = !dirty[tab]; }
  function markDirty() { dirty[tab] = true; refreshSave(); setStatus(""); }
  function counter(len, lo, hi) {
    var ok = len >= lo && len <= hi;
    return { text: len + " characters (aim for " + lo + " to " + hi + ")", cls: "ctr " + (ok ? "good" : len === 0 ? "" : "warn") };
  }
  function textField(label, value, onInput, opts) {
    opts = opts || {};
    var input = h(opts.area ? "textarea" : "input", { type: opts.area ? false : (opts.type || "text"), rows: opts.rows, placeholder: opts.placeholder || "", autocomplete: "off", readonly: opts.readonly ? "" : false });
    input.value = value || "";
    input.oninput = function () { onInput(input.value); };
    var kids = [h("span", { text: label }), input];
    if (opts.note) kids.push(h("small", { class: "note", text: opts.note }));
    var lab = h("label", { class: "fld" + (opts.wide ? " wide" : "") }, kids);
    lab.input = input;
    return lab;
  }
  function snippet(urlText, getTitle, getDesc) {
    var u = h("div", { class: "u" }), t = h("div", { class: "t" }), d = h("div", { class: "d" });
    var box = h("div", { class: "snip", "aria-label": "How this may look in Google" }, [u, t, d]);
    function clip(s, n) { return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s; }
    box.update = function () { u.textContent = urlText; t.textContent = clip(getTitle(), 60); d.textContent = clip(getDesc(), 155); };
    box.update();
    return box;
  }


  /* ---------- Layout editor (rows of photos side by side) ---------- */
  var PRESETS = [
    { id: "12", label: "One wide photo", w: [12] },
    { id: "6-6", label: "Two equal", w: [6, 6] },
    { id: "5-7", label: "Narrow + wide", w: [5, 7] },
    { id: "7-5", label: "Wide + narrow", w: [7, 5] },
    { id: "4-8", label: "Small + large", w: [4, 8] },
    { id: "8-4", label: "Large + small", w: [8, 4] },
    { id: "4-4-4", label: "Three equal", w: [4, 4, 4] }
  ];
  var SHAPES = [["", "Original"], ["1/1", "1:1"], ["4/5", "4:5"], ["3/4", "3:4"], ["2/3", "2:3"], ["5/4", "5:4"], ["4/3", "4:3"], ["3/2", "3:2"], ["16/9", "16:9"], ["3/1", "3:1"]];
  function layoutOn(list) { return list.some(function (p) { return p.row != null; }); }
  function toRows(list) {
    var rows = [], cur = null, last = null, pend = [];
    list.forEach(function (p) {
      if (p.row == null) { pend.push(p); return; }
      if (!cur || p.row !== last) { cur = { cols: [], al: p.al || "" }; rows.push(cur); last = p.row; }
      if (p.stack && cur.cols.length) cur.cols[cur.cols.length - 1].items.push(p);
      else cur.cols.push({ w: p.cols || 6, items: [p] });
    });
    for (var i = 0; i < pend.length; i += 2) {
      var pair = pend.slice(i, i + 2);
      rows.push({ al: "", cols: pair.map(function (p) { return { w: pair.length === 1 ? 12 : 6, items: [p] }; }) });
    }
    return rows;
  }
  function writeRows(list, rows) {
    var out = [], n = 0;
    rows.forEach(function (r) {
      var cols = r.cols.filter(function (c) { return c.items.length; });
      if (!cols.length) return;
      n++;
      cols.forEach(function (c, ci) {
        c.items.forEach(function (p, k) {
          p.row = n;
          if (k === 0) { p.cols = c.w; delete p.stack; } else { delete p.cols; p.stack = true; }
          if (ci === 0 && k === 0 && r.al) p.al = r.al; else delete p.al;
          out.push(p);
        });
      });
    });
    list.length = 0; out.forEach(function (p) { list.push(p); });
  }
  function clearLayout(list) {
    layBackup = list.map(function (p) { return { p: p, row: p.row, cols: p.cols, stack: p.stack, al: p.al }; });
    list.forEach(function (p) { delete p.row; delete p.cols; delete p.stack; delete p.al; });
  }
  function rowSum(r) { return r.cols.reduce(function (a, c) { return a + c.w; }, 0); }
  function presetOf(r) {
    var key = r.cols.map(function (c) { return c.w; }).join("-");
    return PRESETS.filter(function (p) { return p.id === key; })[0] || null;
  }
  function setPreset(r, preset) {
    var n = preset.w.length;
    while (r.cols.length > n) { var x = r.cols.pop(); x.items.forEach(function (p) { r.cols[n - 1].items.push(p); }); }
    while (r.cols.length < n) r.cols.push({ w: 6, items: [] });
    preset.w.forEach(function (w, i) { r.cols[i].w = w; });
    r.al = "";
  }
  function readDom(box) {
    var byId = {}, list = curItems();
    list.forEach(function (p) { byId[p.id] = p; });
    var rows = [];
    Array.prototype.forEach.call(box.querySelectorAll(".lrow"), function (rowEl) {
      var cols = Array.prototype.map.call(rowEl.querySelectorAll(".lcol"), function (colEl) {
        return { w: +colEl.dataset.w, items: Array.prototype.map.call(colEl.querySelectorAll(".lph"), function (el) { return byId[+el.dataset.id]; }).filter(Boolean) };
      });
      var has = cols.some(function (c) { return c.items.length; });
      if (rowEl.classList.contains("ghost") && !has) return;
      rows.push({ cols: cols, al: rowEl.dataset.al || "" });
    });
    lay.rows = rows;
  }
  function layChanged(box, redraw) {
    readDom(box); writeRows(curItems(), lay.rows); markDirty();
    if (redraw) renderLayout();
  }
  function resizeCol(box, ri, ci, delta) {
    readDom(box);
    var r = lay.rows[ri]; if (!r) return;
    var c = r.cols[ci], nw = c.w + delta;
    if (nw < 2 || nw > 12) return;
    if (delta > 0 && rowSum(r) + delta > 12) {
      var nb = r.cols[ci + 1] || r.cols[ci - 1];
      if (!nb || nb.w - delta < 2) return;
      nb.w -= delta;
    }
    c.w = nw; writeRows(curItems(), lay.rows); markDirty(); renderLayout();
  }

  // How a cropped photo is drawn: a frame of the chosen shape, the photo inside it zoomed and moved.
  function cropOf(p) {
    if (!p.ar) return null;
    var m = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(p.ar); if (!m) return null;
    var fx = p.fx == null ? 50 : p.fx, fy = p.fy == null ? 50 : p.fy, z = Math.max(1, Math.min(4, p.z || 1));
    return { ar: m[1] + " / " + m[2], css: "position:absolute;width:" + (z * 100) + "%;height:" + (z * 100) + "%;max-width:none;left:-" + ((z - 1) * fx).toFixed(2) + "%;top:-" + ((z - 1) * fy).toFixed(2) + "%;object-fit:cover;object-position:" + fx + "% " + fy + "%" };
  }
  function drawPhoto(frame, p) {
    var el = mediaEl(p, false), c = cropOf(p);
    frame.style.aspectRatio = c ? c.ar : (p.w && p.h ? p.w + " / " + p.h : "");
    if (c) el.style.cssText = c.css;
    frame.appendChild(el);
    return el;
  }
  function openCrop(p) {
    var ar = p.ar || "", fx = p.fx == null ? 50 : p.fx, fy = p.fy == null ? 50 : p.fy, z = p.z || 1;
    var natAR = p.w && p.h ? p.w / p.h : 1;
    var ov = h("div", { class: "cropmod", role: "dialog", "aria-label": "Crop photo" });
    var panel = h("div", { class: "cm-panel" });
    var frame = h("div", { class: "cm-frame" }), img = null;
    var shapes = h("div", { class: "cm-shapes" }), zoom = h("input", { type: "range", min: "1", max: "3", step: "0.05", "aria-label": "Zoom" });
    zoom.value = z;
    function ratio() { var m = ar && /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(ar); return m ? (+m[1]) / (+m[2]) : natAR; }
    function draw() {
      frame.innerHTML = "";
      var tmp = { w: p.w, h: p.h, src: p.src, thumb: "", preview: p.preview, ar: ar || (z > 1 ? w2ar() : ""), fx: fx, fy: fy, z: z };
      img = drawPhoto(frame, tmp);
      frame.style.aspectRatio = ar ? ar.replace("/", " / ") : String(natAR);
      frame.style.width = "min(100%, 360px, " + (50 * ratio()).toFixed(1) + "vh)";
      Array.prototype.forEach.call(shapes.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.ar === ar)); });
    }
    function w2ar() { return p.w + "/" + p.h; }
    SHAPES.forEach(function (sh) { shapes.appendChild(h("button", { type: "button", "data-ar": sh[0], text: sh[1], onclick: function () { ar = sh[0]; draw(); } })); });
    zoom.oninput = function () { z = +zoom.value; draw(); };
    var drag = null;
    frame.onpointerdown = function (e) { drag = { x: e.clientX, y: e.clientY, fx: fx, fy: fy }; frame.setPointerCapture(e.pointerId); };
    frame.onpointermove = function (e) {
      if (!drag) return;
      var W = frame.clientWidth, H = frame.clientHeight, r = ratio(), s0 = Math.max(W / (natAR * 1000), H / 1000), iw = natAR * 1000 * s0 * z, ih = 1000 * s0 * z;
      var ox = iw - W, oy = ih - H;
      if (ox > 1) fx = Math.max(0, Math.min(100, drag.fx - (e.clientX - drag.x) / ox * 100));
      if (oy > 1) fy = Math.max(0, Math.min(100, drag.fy - (e.clientY - drag.y) / oy * 100));
      fx = Math.round(fx * 10) / 10; fy = Math.round(fy * 10) / 10; draw();
    };
    frame.onpointerup = frame.onpointercancel = function () { drag = null; };
    var close = function () { ov.remove(); };
    panel.appendChild(h("h3", { text: "Crop photo" }));
    panel.appendChild(h("p", { class: "note", text: "Choose a shape, then drag the photo to choose what stays in view. The original file is not changed, and the enlarged view still shows the whole photo." }));
    panel.appendChild(shapes); panel.appendChild(frame);
    panel.appendChild(h("label", { class: "cm-zoom" }, [h("span", { text: "Zoom" }), zoom]));
    panel.appendChild(h("div", { class: "cm-actions" }, [
      h("button", { type: "button", class: "btn primary", text: "Apply", onclick: function () {
        if (!ar && z <= 1) { delete p.ar; delete p.fx; delete p.fy; delete p.z; }
        else { p.ar = ar || w2ar(); p.fx = fx; p.fy = fy; if (z > 1) p.z = Math.round(z * 100) / 100; else delete p.z; }
        close(); markDirty(); if (lay || view === "layout") renderLayout();
      } }),
      h("button", { type: "button", class: "btn", text: "Cancel", onclick: close }),
      h("button", { type: "button", class: "link", text: "Reset crop", onclick: function () { ar = ""; fx = 50; fy = 50; z = 1; zoom.value = 1; draw(); } })
    ]));
    ov.appendChild(panel); document.body.appendChild(ov);
    ov.onclick = function (e) { if (e.target === ov) close(); };
    draw();
  }

  function ghostRow(last) {
    var col = h("div", { class: "lcol", "data-w": 12, style: "--w:12" });
    col.appendChild(h("span", { class: "ldrop", text: "Drop here to start a new row" }));
    return h("div", { class: "lrow ghost" + (last ? " last" : ""), "data-al": "" }, [h("div", { class: "lcols" }, [col])]);
  }
  function renderLayout() {
    var box = $("#lay"), list = curItems();
    box.innerHTML = ""; layoutSort.forEach(function (x) { x.destroy(); }); layoutSort = [];
    box.appendChild(modeSwitch(list, layoutOn(list)));
    if (!layoutOn(list)) { lay = null; renderAutoPanel(box, list); return; }
    if (!lay) lay = { rows: toRows(list) };
    writeRows(list, lay.rows);
    box.appendChild(h("p", { class: "hint", text: "Drag a photo onto the left or right edge of another to put them side by side, onto the top or bottom half to stack them, or between rows to start a new row. Rows re-balance on their own. Use − and + to resize a box, ✂ to crop. Visitors on phones always see one column." }));
    var rowsEl = h("div", { class: "lrows" });
    lay.rows.forEach(function (r, ri) {
      var preset = presetOf(r), sum = rowSum(r);
      var sel = h("select", { "aria-label": "Row shape" });
      PRESETS.forEach(function (p) { var o = h("option", { value: p.id, text: p.label }); if (preset && preset.id === p.id) o.selected = true; sel.appendChild(o); });
      if (!preset) sel.insertBefore(h("option", { value: "custom", text: "Custom widths", selected: "" }), sel.firstChild);
      sel.onchange = function () {
        var p = PRESETS.filter(function (x) { return x.id === sel.value; })[0]; if (!p) return;
        readDom(box); setPreset(lay.rows[ri], p); writeRows(curItems(), lay.rows); markDirty(); renderLayout();
      };
      var empty = r.cols.every(function (c) { return !c.items.length; });
      var bar = h("div", { class: "lbar" }, [h("span", { class: "lgrip", "aria-hidden": "true", text: "⋮⋮", title: "Drag to move the row" }), h("span", { class: "lno", text: "Row " + (ri + 1) }), sel]);
      if (sum < 12) {
        var al = h("select", { "aria-label": "Row position" });
        [["", "Align left"], ["center", "Center"], ["end", "Align right"]].forEach(function (o) { var op = h("option", { value: o[0], text: o[1] }); if ((r.al || "") === o[0]) op.selected = true; al.appendChild(op); });
        al.onchange = function () { readDom(box); lay.rows[ri].al = al.value; writeRows(curItems(), lay.rows); markDirty(); renderLayout(); };
        bar.appendChild(al);
      }
      if (empty) bar.appendChild(h("button", { type: "button", class: "link danger", text: "Remove row", onclick: function () { readDom(box); lay.rows.splice(ri, 1); writeRows(curItems(), lay.rows); markDirty(); renderLayout(); } }));
      var cols = h("div", { class: "lcols", style: r.al === "center" ? "justify-content:center" : r.al === "end" ? "justify-content:flex-end" : "" });
      r.cols.forEach(function (c, ci) {
        var col = h("div", { class: "lcol", "data-w": c.w, style: "--w:" + c.w });
        col.appendChild(h("div", { class: "lcw" }, [
          h("button", { type: "button", "aria-label": "Narrower", text: "−", onclick: function () { resizeCol(box, ri, ci, -1); } }),
          h("span", { text: c.w + "/12" }),
          h("button", { type: "button", "aria-label": "Wider", text: "+", onclick: function () { resizeCol(box, ri, ci, 1); } })
        ]));
        c.items.forEach(function (p) {
          var ph = h("div", { class: "lph", "data-id": p.id, title: p.caption || p.alt || "" });
          drawPhoto(ph, p);
          ph.appendChild(h("button", { type: "button", class: "cropbtn", "aria-label": "Crop photo", title: "Crop", text: "✂", onclick: function () { openCrop(p); } }));
          if (p.ar) ph.appendChild(h("span", { class: "cropped", text: p.ar.replace("/", ":") }));
          ph.appendChild(h("button", { type: "button", class: "del", "aria-label": "Remove photo", text: "×", onclick: function () {
            var l = curItems(), i = l.indexOf(p); if (i > -1) l.splice(i, 1);
            readDom(box); lay.rows.forEach(function (rr) { rr.cols.forEach(function (cc) { cc.items = cc.items.filter(function (q) { return q !== p; }); }); });
            writeRows(curItems(), lay.rows); markDirty(); renderLayout();
          } }));
          col.appendChild(ph);
        });
        if (!c.items.length) col.appendChild(h("span", { class: "ldrop", text: "Drop a photo here" }));
        cols.appendChild(col);
      });
      var rowEl = h("div", { class: "lrow", "data-al": r.al || "" }, [bar, cols]);
      rowEl._row = r;
      Array.prototype.forEach.call(cols.querySelectorAll(".lcol"), function (ce, k) { ce._col = r.cols[k]; });
      Array.prototype.forEach.call(cols.querySelectorAll(".lph"), function (pe) { pe._p = list.filter(function (q) { return q.id === +pe.dataset.id; })[0]; pe.onpointerdown = function (e) { startDnD(e, { kind: "photo", p: pe._p, el: pe }); }; });
      bar.querySelector(".lgrip").onpointerdown = function (e) { startDnD(e, { kind: "row", row: r, el: rowEl }); };
      rowsEl.appendChild(rowEl);
    });
    rowsEl.appendChild(ghostRow(true));
    box.appendChild(rowsEl);
    box.appendChild(h("div", { class: "lfoot" }, [
      h("button", { type: "button", class: "btn", text: "+ Add row", onclick: function () { readDom(box); lay.rows.push({ al: "", cols: [{ w: 6, items: [] }, { w: 6, items: [] }] }); markDirty(); renderLayout(); } })
    ]));
  }

  /* ---------- Drag and drop in the layout view ---------- */
  function equalize(r) {
    var n = r.cols.length; if (n < 1 || n > 4) return;
    r.cols.forEach(function (c) { c.w = 12 / n; }); r.al = "";
  }
  function findPos(p) {
    for (var i = 0; i < lay.rows.length; i++) for (var j = 0; j < lay.rows[i].cols.length; j++) {
      var c = lay.rows[i].cols[j], k = c.items.indexOf(p);
      if (k > -1) return { row: lay.rows[i], col: c, k: k };
    }
    return null;
  }
  function hit(x, y, pl) {
    var box = $("#lay"), rowsEl = box.querySelector(".lrows"); if (!rowsEl) return null;
    var rr = rowsEl.getBoundingClientRect();
    if (x < rr.left - 30 || x > rr.right + 30) return null;
    var rowEls = Array.prototype.slice.call(rowsEl.querySelectorAll(".lrow:not(.ghost)")), ghost = rowsEl.querySelector(".lrow.ghost");
    var gr = ghost ? ghost.getBoundingClientRect() : null, n = rowEls.length, BAND = 30;
    var rects = rowEls.map(function (e) { return e.querySelector(".lcols").getBoundingClientRect(); });
    var outer = rowEls.map(function (e) { return e.getBoundingClientRect(); });
    for (var i = 0; i <= n; i++) {
      var top = i === 0 ? (n ? rects[0].top - 90 : (gr ? gr.top - 20 : y)) : rects[i - 1].bottom - BAND;
      var bot = i === n ? (gr ? gr.bottom + 40 : (n ? rects[n - 1].bottom + 60 : y + 1)) : rects[i].top + BAND;
      if (y >= top && y <= bot) {
        var line = i === 0 ? (n ? outer[0].top - 8 : (gr ? gr.top : y)) : i === n ? (gr ? gr.top - 8 : outer[n - 1].bottom + 8) : outer[i].top - 8;
        if (pl.kind === "row") { var me = lay.rows.indexOf(pl.row); if (i === me || i === me + 1) return null; }
        return { t: "row", index: i, line: line, left: rr.left, width: rr.width };
      }
    }
    if (pl.kind === "row") return null;
    for (i = 0; i < n; i++) {
      var R = rects[i];
      if (y < R.top || y > R.bottom) continue;
      var cols = Array.prototype.slice.call(rowEls[i].querySelectorAll(".lcol")), rm = rowEls[i]._row, forced = "", col = null;
      cols.forEach(function (c) { var r = c.getBoundingClientRect(); if (!col && x >= r.left - 4 && x <= r.right + 4) col = c; });
      if (!col) { col = x < cols[0].getBoundingClientRect().left ? cols[0] : cols[cols.length - 1]; forced = x < cols[0].getBoundingClientRect().left ? "l" : "r"; }
      var cr = col.getBoundingClientRect(), items = Array.prototype.slice.call(col.querySelectorAll(".lph"));
      if (!items.length) return { t: "into", col: col._col, rect: cr };
      var it = null, best = 1e9;
      items.forEach(function (e) { var r = e.getBoundingClientRect(), d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0; if (d < best) { best = d; it = e; } });
      var ir = it.getBoundingClientRect(), fx = (x - ir.left) / ir.width;
      var canSide = rm.cols.length < 4;
      if (it._p === pl.p) return null;
      if (canSide && (forced || fx < .25 || fx > .75)) return { t: "side", row: rm, col: col._col, after: forced ? forced === "r" : fx > .5, rect: cr };
      return { t: "stack", col: col._col, ref: it._p, after: y > ir.top + ir.height / 2, rect: ir };
    }
    return null;
  }
  function applyDrop(pl, tg) {
    var rows = lay.rows;
    if (pl.kind === "row") {
      var from = rows.indexOf(pl.row); rows.splice(from, 1);
      var at = tg.index > from ? tg.index - 1 : tg.index; rows.splice(at, 0, pl.row);
    } else {
      var pos = findPos(pl.p), eq = [];
      if (!pos) return;
      var srcRowIdx = rows.indexOf(pos.row), srcRowGone = false;
      pos.col.items.splice(pos.k, 1);
      var srcGone = false;
      if (!pos.col.items.length && !(tg.t === "into" && tg.col === pos.col)) {
        pos.row.cols.splice(pos.row.cols.indexOf(pos.col), 1); srcGone = true;
        if (!pos.row.cols.length) { rows.splice(srcRowIdx, 1); srcRowGone = true; } else eq.push(pos.row);
      }
      if (tg.t === "into") tg.col.items.push(pl.p);
      else if (tg.t === "stack") { var ci = tg.col.items.indexOf(tg.ref); tg.col.items.splice(ci + (tg.after ? 1 : 0), 0, pl.p); }
      else if (tg.t === "side") { var k2 = tg.row.cols.indexOf(tg.col); tg.row.cols.splice(k2 + (tg.after ? 1 : 0), 0, { w: 6, items: [pl.p] }); eq.push(tg.row); }
      else if (tg.t === "row") {
        var nr = { al: "", cols: [{ w: 12, items: [pl.p] }] };
        var idx = tg.index - (srcRowGone && srcRowIdx < tg.index ? 1 : 0);
        rows.splice(Math.max(0, Math.min(idx, rows.length)), 0, nr);
      }
      eq.forEach(equalize);
    }
    writeRows(curItems(), rows); markDirty(); renderLayout();
  }
  function startDnD(e, pl) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest && e.target.closest("button,select,input")) return;
    var box = $("#lay"), sx = e.clientX, sy = e.clientY, on = false, ghost = null, ind = null, tg = null, raf = 0, px = sx, py = sy;
    function begin() {
      on = true; box.classList.add("dragging"); pl.el.classList.add("lifting"); document.body.classList.add("dnd");
      if (pl.kind === "photo") { ghost = pl.el.cloneNode(true); ghost.className = "dnd-ghost"; ghost.style.width = Math.min(150, pl.el.offsetWidth) + "px"; Array.prototype.forEach.call(ghost.querySelectorAll("button,span"), function (x) { x.remove(); }); }
      else ghost = h("div", { class: "dnd-ghost row", text: "Row " + (lay.rows.indexOf(pl.row) + 1) });
      document.body.appendChild(ghost);
      ind = h("div", { class: "dz" }); box.appendChild(ind); loop();
    }
    function show() {
      var br = box.getBoundingClientRect();
      if (!tg) { ind.style.display = "none"; return; }
      ind.style.display = "block"; ind.className = "dz " + tg.t; ind.textContent = "";
      var l, t, w, hh;
      if (tg.t === "row") { l = tg.left - br.left; t = tg.line - br.top - 4; w = tg.width; hh = 8; ind.textContent = "New row"; }
      else if (tg.t === "side") { var r = tg.rect; l = (tg.after ? r.right + 3 : r.left - 9) - br.left; t = r.top - br.top; w = 8; hh = r.height; }
      else if (tg.t === "stack") { var q = tg.rect; l = q.left - br.left; t = (tg.after ? q.bottom : q.top) - br.top - 4; w = q.width; hh = 8; }
      else { var c = tg.rect; l = c.left - br.left; t = c.top - br.top; w = c.width; hh = c.height; }
      ind.style.left = l + "px"; ind.style.top = t + "px"; ind.style.width = w + "px"; ind.style.height = hh + "px";
    }
    function loop() {
      if (!on) return;
      var vh = window.innerHeight, dy = py < 70 ? -Math.ceil((70 - py) / 5) : py > vh - 70 ? Math.ceil((py - (vh - 70)) / 5) : 0;
      if (dy) { window.scrollBy(0, dy); tg = hit(px, py, pl); show(); }
      raf = requestAnimationFrame(loop);
    }
    function move(ev) {
      px = ev.clientX; py = ev.clientY;
      if (!on) { if (Math.abs(px - sx) + Math.abs(py - sy) < 6) return; begin(); }
      ghost.style.transform = "translate(" + (px + 14) + "px," + (py + 14) + "px)";
      tg = hit(px, py, pl); show();
    }
    function done(ev, cancel) {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", can); window.removeEventListener("keydown", key);
      cancelAnimationFrame(raf);
      if (!on) return;
      on = false; box.classList.remove("dragging"); pl.el.classList.remove("lifting"); document.body.classList.remove("dnd");
      ghost.remove(); ind.remove();
      if (!cancel && tg) applyDrop(pl, tg);
    }
    function up(ev) { done(ev, false); }
    function can(ev) { done(ev, true); }
    function key(ev) { if (ev.key === "Escape") done(ev, true); }
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", can); window.addEventListener("keydown", key);
    e.preventDefault();
  }

  /* ---------- Automatic layout settings ---------- */
  function layCfgObj() { return editing ? (editing.layout || {}) : (layoutFile[tab] || {}); }
  function layCfg() { var o = layCfgObj(); return { cols: +o.cols >= 2 && +o.cols <= 6 ? +o.cols : 0, phone: +o.phone === 2 ? 2 : 1, even: o.even !== false, offs: Array.isArray(o.offs) ? o.offs.slice(0, 6) : [] }; }
  function setLayCfg(patch) {
    var c = Object.assign(layCfg(), patch), o = {};
    if (c.cols) o.cols = c.cols;
    if (c.phone === 2) o.phone = 2;
    if (!c.even) { o.even = false; if (c.offs && c.offs.length) o.offs = c.offs; }
    if (editing) editing.layout = Object.keys(o).length ? o : null;
    else { if (Object.keys(o).length) layoutFile[tab] = o; else delete layoutFile[tab]; layoutDirty[tab] = true; }
    markDirty();
  }
  function autoRows(list) {
    var c = layCfg(), n = Math.max(2, Math.min(4, c.cols || 4, list.length));
    if (list.length < 2 || !window.sajgalMasonry) return toRows(list);
    var rs = list.map(function (p) { return p.w && p.h ? p.h / p.w : 1.25; }), r = window.sajgalMasonry.plan(n, rs, 0.04, !c.even, list.map(function (p) { return (p.preview || p.src.replace(/^\//, "")).slice(-60); })), cols = [], i;
    for (i = 0; i < n; i++) cols.push({ w: 12 / n, items: [] });
    list.forEach(function (p, k) { cols[r.colOf[k]].items.push(p); });
    return [{ al: "", cols: cols }];
  }
  function startManual(list) {
    if (!list.length) { setStatus("Add photos first.", true); return; }
    if (layBackup.length && layBackup.length === list.length && layBackup.every(function (b) { return list.indexOf(b.p) > -1; })) {
      layBackup.forEach(function (b) { if (b.row != null) { b.p.row = b.row; b.p.cols = b.cols; b.p.stack = b.stack; if (b.al) b.p.al = b.al; } });
    }
    if (!layoutOn(list)) { lay = { rows: autoRows(list) }; writeRows(list, lay.rows); }
    markDirty(); renderLayout();
  }
  var undoShuffle = null;
  function snapshotLayout(list) { return { list: list, order: list.slice(), f: list.map(function (p) { return { p: p, row: p.row, cols: p.cols, stack: p.stack, al: p.al, col: p.col }; }) }; }
  // Mix up where the photos sit, keeping the layout type and the number of columns.
  function shuffleLayout(list) {
    if (list.length < 2) return;
    undoShuffle = snapshotLayout(list);
    if (editing && !editing.cover && list[0]) editing.cover = list[0].src; // the cover stays the cover
    if (layoutOn(list)) {
      readDom($("#lay"));
      var slots = [], all = [];
      lay.rows.forEach(function (r) { r.cols.forEach(function (c) { slots.push(c); c.items.forEach(function (p) { all.push(p); }); }); });
      shuffle(all);
      var k = 0; slots.forEach(function (c) { c.items = c.items.map(function () { return all[k++]; }); });
      writeRows(list, lay.rows);
    } else {
      shuffle(list);
      list.forEach(function (p) { delete p.col; });
      lay = null;
    }
    markDirty(); renderLayout();
  }
  function undoLayoutShuffle(list) {
    var u = undoShuffle; if (!u || u.list !== list) return;
    list.length = 0; u.order.forEach(function (p) { list.push(p); });
    u.f.forEach(function (x) { ["row", "cols", "stack", "al", "col"].forEach(function (k) { if (x[k] === undefined) delete x.p[k]; else x.p[k] = x[k]; }); });
    undoShuffle = null; lay = null; markDirty(); renderLayout();
  }
  function modeSwitch(list, manual) {
    var armed = false, t = null;
    var a = h("button", { type: "button", "aria-pressed": String(!manual), text: "Automatic" });
    var m = h("button", { type: "button", "aria-pressed": String(manual), text: "Manual", onclick: function () { if (!manual) startManual(list); } });
    a.onclick = function () {
      if (!manual) return;
      if (!armed) { armed = true; a.textContent = "Click again: your row layout is removed"; t = setTimeout(function () { armed = false; a.textContent = "Automatic"; }, 4000); return; }
      clearTimeout(t); clearLayout(list); lay = null; markDirty(); renderLayout();
    };
    var shuf = h("button", { type: "button", class: "btn", text: "Shuffle photos", title: "Move the photos around. The layout type and the number of columns stay.", onclick: function () { shuffleLayout(list); } });
    var undo = undoShuffle && undoShuffle.list === list ? h("button", { type: "button", class: "link", text: "Undo shuffle", onclick: function () { undoLayoutShuffle(list); } }) : null;
    return h("div", { class: "lay-modebar" }, [h("div", { class: "seg lay-mode", role: "group", "aria-label": "Layout mode" }, [a, m]), shuf, undo,
      h("span", { class: "hint", text: manual ? "You place every photo yourself. Visitors on phones always see one column." : "The site arranges the photos in even columns for every screen size." })]);
  }
  function getMasonrySrc() {
    if (window.__MASONRY_SRC__) return Promise.resolve(window.__MASONRY_SRC__);
    return msrc || (msrc = fetch("masonry.js", { cache: "no-store" }).then(function (r) { return r.text(); }));
  }
  var DRAG_JS = "(" + function () {
    if (document.documentElement.hasAttribute("data-nodrag")) return;
    var d = null, root = document.getElementById("gallery");
    function idOf(a) { return +a.getAttribute("data-id"); }
    function groups() {
      var cs = root.querySelectorAll(".mcol");
      if (!cs.length) return [[].map.call(root.querySelectorAll("a"), idOf)];
      return [].map.call(cs, function (c) { return [].map.call(c.querySelectorAll("a"), idOf); });
    }
    function colEls() { var cs = root.querySelectorAll(".mcol"); return cs.length ? [].slice.call(cs) : [root]; }
    document.addEventListener("click", function (e) { e.preventDefault(); });
    document.addEventListener("dragstart", function (e) { e.preventDefault(); });
    document.addEventListener("pointerdown", function (e) {
      var a = e.target.closest && e.target.closest("#gallery a"); if (!a || e.button) return;
      d = { a: a, x: e.clientX, y: e.clientY, on: false, g: null, t: null };
    });
    var bar = null;
    function clear() { if (bar) { bar.remove(); bar = null; } }
    function place(cls, l, t, w, h) { bar = document.createElement("div"); bar.className = cls; bar.style.cssText = "left:" + (l + window.scrollX) + "px;top:" + (t + window.scrollY) + "px;width:" + w + "px;height:" + h + "px"; document.body.appendChild(bar); }
    // Where would a drop at this point go? Over the middle of a photo: swap with it. Between photos (or on their edges): move in there.
    function target(x, y) {
      var cs = colEls(), best = 0, bd = 1e9;
      cs.forEach(function (c, k) { var r = c.getBoundingClientRect(), dd = Math.abs(x - (r.left + r.width / 2)); if (dd < bd) { bd = dd; best = k; } });
      var as = [].slice.call(cs[best].querySelectorAll("a")), cr = cs[best].getBoundingClientRect(), slot = as.length, i;
      for (i = 0; i < as.length; i++) {
        var r = as[i].getBoundingClientRect();
        if (y >= r.top + r.height * .27 && y <= r.bottom - r.height * .27) return as[i] === d.a ? null : { kind: "swap", a: as[i], r: r };
        if (y < r.top + r.height / 2) { slot = i; break; }
      }
      var yy = slot === 0 ? as[0].getBoundingClientRect().top - 7 : slot === as.length ? as[as.length - 1].getBoundingClientRect().bottom + 1 : (as[slot - 1].getBoundingClientRect().bottom + as[slot].getBoundingClientRect().top) / 2 - 3;
      return { kind: "ins", col: best, slot: slot, as: as, x: cr.left, w: cr.width, y: yy };
    }
    document.addEventListener("pointermove", function (e) {
      if (!d) return;
      if (!d.on) {
        if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 8) return;
        d.on = true; var r = d.a.getBoundingClientRect(); d.g = d.a.cloneNode(true); d.g.className = "dg-ghost"; d.g.style.cssText = "width:" + r.width + "px;height:" + r.height + "px;overflow:hidden;transform:scale(.5);transform-origin:0 0"; d.ox = (e.clientX - r.left) * .5; d.oy = (e.clientY - r.top) * .5;
        document.body.appendChild(d.g); d.a.classList.add("dg-src");
      }
      d.g.style.left = (e.clientX - d.ox) + "px"; d.g.style.top = (e.clientY - d.oy) + "px";
      clear(); d.t = target(e.clientX, e.clientY);
      if (!d.t) return;
      if (d.t.kind === "swap") place("dg-line", d.t.r.left, d.t.r.top, d.t.r.width, d.t.r.height);
      else place("dg-hbar", d.t.x, d.t.y, d.t.w, 10);
    });
    function end(e) {
      if (!d) return; var x = d; d = null; clear();
      if (!x.on) return;
      x.g.remove(); x.a.classList.remove("dg-src");
      if (!x.t) return;
      var gs = groups(), me = idOf(x.a), gi = -1, pi = -1, k;
      gs.forEach(function (g, c) { var p = g.indexOf(me); if (p > -1) { gi = c; pi = p; } });
      if (x.t.kind === "swap") {
        var tid = idOf(x.t.a), tg = -1, tp = -1; gs.forEach(function (g, c) { var p = g.indexOf(tid); if (p > -1) { tg = c; tp = p; } });
        gs[gi][pi] = tid; gs[tg][tp] = me;
      } else {
        var slot = x.t.slot; if (x.t.col === gi && pi < slot) slot--;
        if (x.t.col === gi && slot === pi) return;
        gs[gi].splice(pi, 1); gs[x.t.col].splice(slot, 0, me);
      }
      parent.__apGroups(gs);
    }
    var cols = document.querySelectorAll("#gallery .mcol"), cd = null, cbar = null, natural = document.getElementById("gallery").getAttribute("data-even") === "0";
    function clearC() { if (cbar) { cbar.remove(); cbar = null; } [].forEach.call(cols, function (c) { c.style.opacity = ""; }); }
    document.addEventListener("pointermove", function (e) {
      if (!cd) return;
      if (cd.kind === "off") {
        var v = Math.max(0, Math.min(1.5, cd.v0 + (e.clientY - cd.y0) / cd.unit)); cd.v = v; cols[cd.i].style.marginTop = (v * cd.unit) + "px";
        var wb = cols[cd.i].__cb; if (wb) wb.style.top = (cols[cd.i].getBoundingClientRect().top + window.scrollY - 50) + "px";
        return;
      }
      var to = cd.to, best = 1e9;
      [].forEach.call(cols, function (c, k) { var r = c.getBoundingClientRect(), d = Math.abs(e.clientX - (r.left + r.width / 2)); if (d < best) { best = d; to = k; } });
      cd.to = to; clearC();
      cols[cd.i].style.opacity = ".3";
      if (to !== cd.i) {
        var r = cols[to].getBoundingClientRect(), x = to > cd.i ? r.right + 3 : r.left - 3, g = document.getElementById("gallery").getBoundingClientRect();
        cbar = document.createElement("div"); cbar.className = "dg-ins";
        cbar.style.cssText = "left:" + (x + window.scrollX - 4) + "px;top:" + (g.top + window.scrollY - 6) + "px;height:" + (g.height + 12) + "px";
        document.body.appendChild(cbar);
      }
    });
    function cend() {
      if (!cd) return; var x = cd; cd = null; document.body.style.cursor = ""; clearC();
      if (x.kind === "off") { if (x.v !== x.v0) parent.__apOff(x.i, x.v, cols.length); }
      else if (x.to !== x.i) { var gs = groups(), m = gs.splice(x.i, 1)[0]; gs.splice(x.to, 0, m); parent.__apGroups(gs, { from: x.i, to: x.to }); }
    }
    document.addEventListener("pointerup", cend); document.addEventListener("pointercancel", cend);
    function overlay() {
      [].forEach.call(document.querySelectorAll(".dg-cb"), function (o) { o.remove(); }); clearC();
      cols = document.querySelectorAll("#gallery .mcol");
      if (cols.length < 2) return;
      var anchors = document.querySelectorAll("#gallery a"), unit = [].reduce.call(anchors, function (t, a) { return t + a.getBoundingClientRect().height; }, 0) / anchors.length;
      var mt = function (c) { return parseFloat(c.style.marginTop) || 0; };
      [].forEach.call(cols, function (c, i) {
        var r = c.getBoundingClientRect(), w = document.createElement("div"); w.className = "dg-cb"; c.__cb = w;
        w.style.cssText = "left:" + (r.left + window.scrollX) + "px;width:" + r.width + "px;top:" + (r.top + window.scrollY - 50) + "px";
        var mv = document.createElement("button"); mv.type = "button"; mv.className = "dg-mv"; mv.innerHTML = "<b>\u2194</b>"; mv.title = "Drag sideways to put this column somewhere else";
        mv.onpointerdown = function (e) { e.preventDefault(); e.stopPropagation(); cd = { kind: "mv", i: i, to: i }; try { mv.setPointerCapture(e.pointerId); } catch (x) {} document.body.style.cursor = "grabbing"; cols[i].style.opacity = ".3"; };
        w.appendChild(mv);
        if (natural) {
          var ud = document.createElement("button"); ud.type = "button"; ud.className = "dg-ud"; ud.innerHTML = "<b>\u2195</b>"; ud.title = "Drag up or down to set where this column starts";
          ud.onpointerdown = function (e) { e.preventDefault(); e.stopPropagation(); cd = { kind: "off", i: i, y0: e.clientY, v0: mt(c) / unit, v: mt(c) / unit, unit: unit }; try { ud.setPointerCapture(e.pointerId); } catch (x) {} document.body.style.cursor = "ns-resize"; };
          w.appendChild(ud);
        }
        document.body.appendChild(w);
      });
    }
    document.getElementById("gallery").addEventListener("mbuilt", overlay); overlay();
    document.addEventListener("pointerup", end); document.addEventListener("pointercancel", end);
  }.toString() + ")();";
  function autoPreview(list, c) {
    var box = h("div", { class: "ap" }), seg = h("div", { class: "seg" }), stage = h("div", { class: "ap-stage" });
    var frame = h("iframe", { class: "ap-frame", title: "Preview of the automatic layout", sandbox: "allow-same-origin allow-scripts" });
    [["desktop", "Computer"], ["phone", "Phone"]].forEach(function (x) {
      seg.appendChild(h("button", { type: "button", "aria-pressed": String(apMode === x[0]), text: x[1], onclick: function () { if (apMode !== x[0]) { apMode = x[0]; renderLayout(); } } }));
    });
    box.appendChild(h("div", { class: "ap-head" }, [h("strong", { text: "Preview" }), seg, h("span", { class: "hint", text: apMode === "phone" ? "Switch to Computer to rearrange photos and columns." : "Drag a photo onto another to swap them, or between two photos to move it there. Use ↔ above a column to move it" + (layCfg().even ? "." : ", ↕ to raise or lower it.") })]));
    window.__apGroups = function (gs, mv) {
      var n = gs.length, byId = {}, i, r;
      list.forEach(function (p) { byId[p.id] = p; });
      var next = [], longest = Math.max.apply(null, gs.map(function (g) { return g.length; }));
      for (r = 0; r < longest; r++) gs.forEach(function (g, c) { if (g[r] != null && byId[g[r]]) { next.push(byId[g[r]]); if (n > 1) byId[g[r]].col = c; } });
      if (next.length !== list.length) return;
      for (i = 0; i < next.length; i++) list[i] = next[i];
      if (n > 1 && n <= 6) {
        var cc = layCfg(), patch = { cols: n };
        if (mv && cc.offs.length) { var of = []; for (i = 0; i < n; i++) of.push(cc.offs[i] != null ? cc.offs[i] : 0); var y = of.splice(mv.from, 1)[0]; of.splice(mv.to, 0, y); patch.offs = of; }
        setLayCfg(patch);
      }
      markDirty(); renderLayout();
    };
    window.__apOff = function (idx, val, n) {
      var cc = layCfg(), of = [], i, pat = [0, 0.3, 0.1, 0.42, 0.19, 0.36];
      for (i = 0; i < n; i++) of.push(cc.offs[i] != null ? cc.offs[i] : pat[i % pat.length]);
      of[idx] = Math.max(0, Math.min(1.5, Math.round(val * 20) / 20)); setLayCfg({ offs: of }); renderLayout();
    };
    stage.appendChild(frame); box.appendChild(stage);
    var W = apMode === "phone" ? 390 : 1440;
    function link(p) {
      var q = cropOf(p), src = p.preview || p.src.replace(/^\//, ""), raw = rawUrl(p.src);
      return '<a href="#" data-id="' + p.id + '"' + (p.col != null ? ' data-col="' + p.col + '"' : "") + (q ? ' class="crop" style="aspect-ratio:' + q.ar + '"' : "") + '><img src="' + escA(src) + '" alt="" ' + (p.w && p.h ? 'width="' + p.w + '" height="' + p.h + '" ' : "") + "onerror=\"this.onerror=null;this.src='" + escA(raw) + "'\"" + (q ? ' style="' + q.css + '"' : "") + "></a>";
    }
    var opts = JSON.stringify({ cols: c.cols, phone: c.phone, even: c.even, offs: c.offs });
    getMasonrySrc().then(function (src) {
      frame.srcdoc = '<!doctype html><html' + (apMode === 'phone' ? ' data-nodrag' : '') + '><head><meta charset="utf-8"><base href="' + escA(location.href) + '"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + pageCss() + '</style></head><body><main class="gut"><div class="gallery" id="gallery'+(c.even?'':'" data-even="0')+'">' + list.map(link).join("") + "</div></main><script>" + src.replace(/<\/script/gi, "<\\/script") + ";window.__m=sajgalMasonry(document.getElementById('gallery'),[].slice.call(document.querySelectorAll('#gallery a'))," + opts + ");" + DRAG_JS + "</scr" + "ipt><style>#gallery a{cursor:grab}.dg-ghost{position:fixed;z-index:9;pointer-events:none;opacity:.8;box-shadow:0 6px 24px rgba(0,0,0,.3)}.dg-src{opacity:.3}.dg-cb{position:absolute;z-index:7;display:flex;gap:6px;justify-content:center}.dg-cb button{font:600 14px/1 sans-serif;height:36px;border:0;border-radius:18px;background:#111;color:#fff;touch-action:none;display:flex;align-items:center;gap:6px;padding:0 14px}.dg-cb b{font-size:28px;line-height:1;font-weight:400}.dg-cb button{width:48px;justify-content:center;padding:0}.dg-mv{cursor:grab}.dg-ud{cursor:ns-resize}.dg-cb button:hover{background:#1565c0}.dg-ins{position:absolute;z-index:8;width:8px;border-radius:4px;background:#1565c0;box-shadow:0 0 0 2px #fff;pointer-events:none}.dg-hbar{position:absolute;z-index:8;border-radius:5px;background:#1565c0;box-shadow:0 0 0 2px #fff;pointer-events:none}.dg-line{position:absolute;z-index:8;box-sizing:border-box;border:8px solid #1565c0;background:rgba(21,101,192,.25);pointer-events:none}</style></body></html>";
    });
    function fit() {
      var sw = stage.clientWidth || 900, k = Math.min(1, sw / W), d = frame.contentDocument, hh = d && d.documentElement ? d.documentElement.scrollHeight : 800;
      frame.style.width = W + "px"; frame.style.height = hh + "px"; frame.style.transform = "scale(" + k + ")"; frame.style.transformOrigin = "top left";
      frame.style.left = apMode === "phone" ? Math.max(0, (sw - W * k) / 2) + "px" : "0px";
      stage.style.height = Math.round(hh * k) + "px";
    }
    frame.onload = function () { fit(); setTimeout(fit, 400); setTimeout(fit, 1500); };
    return box;
  }
  function renderAutoPanel(box, list) {
    var c = layCfg(), ctl = h("div", { class: "auto-ctl" });
    function row(label, opts, cur, key, note) {
      var seg = h("div", { class: "seg" });
      opts.forEach(function (o) {
        seg.appendChild(h("button", { type: "button", "aria-pressed": String(o[0] === cur), text: o[1], onclick: function () { if (o[0] === cur) return; var p = {}; p[key] = o[0]; setLayCfg(p); renderLayout(); } }));
      });
      return h("div", { class: "auto-row" }, [h("span", { class: "auto-label", text: label }), seg, note ? h("span", { class: "hint", text: note }) : null]);
    }
    ctl.appendChild(row("Columns on a computer", [[0, "Auto"], [2, "2"], [3, "3"], [4, "4"], [5, "5"], [6, "6"]], c.cols, "cols", "Auto uses 3 to 5, depending on the screen width."));
    ctl.appendChild(row("Columns on a phone", [[1, "1"], [2, "2"]], c.phone, "phone", "One column shows each photo large."));
    ctl.appendChild(row("Bottom edge", [[true, "Even"], [false, "Natural"]], c.even, "even", "Even: all columns end at the same height, with slightly wider columns where there is less to show. Natural: equal columns with staggered tops and bottoms."));
    box.appendChild(h("div", { class: "auto-panel" }, [ctl, autoPreview(list, c)]));
  }
  function renderViewToggle() {
    var box = $("#viewtoggle"), m = meta(tab);
    var ok = m.kind === "photos" || (m.kind === "entries" && !!editing);
    box.hidden = !ok; box.innerHTML = "";
    if (!ok) return;
    [["text", "Photos and text"], ["layout", "Layout"]].forEach(function (v) {
      box.appendChild(h("button", { type: "button", "aria-pressed": String(view === v[0]), text: v[1], onclick: function () {
        if (view === v[0]) return; view = v[0]; lay = null; renderGrid(); renderViewToggle(); applyHints();
      } }));
    });
  }

  /* ---------- Draft, preview and publish ---------- */
  var publishing = false, saving = false, liveWait = "", confirmPub = false, confirmDiscard = false, noteMsg = "";
  try { noteMsg = sessionStorage.getItem("sajgal-note") || ""; sessionStorage.removeItem("sajgal-note"); } catch (x) {}
  function pageCss() {
    var out = "";
    Array.prototype.forEach.call(document.styleSheets, function (sh) {
      try {
        var t = Array.prototype.map.call(sh.cssRules, function (r) { return r.cssText; }).join("\n");
        if (t.indexOf(".gallery") > -1 && t.indexOf("--gap") > -1) out += t;
      } catch (e) {}
    });
    return out;
  }
  function escA(t) { return String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
  function previewDoc() {
    var m = meta(tab), list, name;
    if (editing) { list = editing.photos; name = ENT[tab].base + "/" + editing.slug; }
    else if (m.kind === "photos") { list = state[tab]; name = "/" + (tab === "fashion" ? "fashion-shows" : tab); }
    else { list = state.personal; name = "/personal"; }
    function link(p) {
      var c = cropOf(p), src = p.preview || p.src.replace(/^\//, "");
      return '<a href="#"' + (c ? ' class="crop" style="aspect-ratio:' + c.ar + '"' : "") + '><img src="' + escA(src) + '" alt=""' + (c ? ' style="' + c.css + '"' : "") + "></a>";
    }
    var g;
    if (layoutOn(list)) {
      g = '<div class="gallery rows">' + toRows(list).map(function (r) {
        return '<div class="row"' + (r.al === "center" ? ' style="--j:center"' : r.al === "end" ? ' style="--j:flex-end"' : "") + ">" + r.cols.map(function (c) { return '<div class="col" style="--w:' + c.w + '">' + c.items.map(link).join("") + "</div>"; }).join("") + "</div>";
      }).join("") + "</div>";
    } else { var lc = layCfg(); g = '<div class="gallery" id="gallery"' + (lc.cols ? ' data-cols="' + lc.cols + '"' : "") + (lc.phone === 2 ? ' data-phone="2"' : "") + (lc.even ? "" : ' data-even="0"' + (lc.offs.length ? ' data-offs="' + lc.offs.join(",") + '"' : "")) + ">" + list.map(link).join("") + "</div>"; }
    var arrow = '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 10H3M8 5l-5 5 5 5"/></svg>';
    return { name: name, html: '<!doctype html><html><head><meta charset="utf-8"><base href="' + escA(location.href) + '"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + pageCss() + '</style></head><body><a class="back" href="#">' + arrow + '</a><main class="gut">' + g + "</main></body></html>" };
  }
  function openPreview() {
    var pv = previewDoc(), mode = "desktop";
    var ov = h("div", { class: "pv-over", role: "dialog", "aria-label": "Draft preview" });
    var close = function () { window.removeEventListener("resize", fit); ov.remove(); };
    var seg = h("div", { class: "seg pv-seg" });
    var url = h("span", { class: "pv-url", text: "Screen-size preview of the page you are editing: " + pv.name });
    ov.appendChild(h("div", { class: "pv-chrome" }, [h("span", { class: "pv-dots", text: "● ● ●" }), url, seg, h("button", { type: "button", class: "btn", text: "Close preview", onclick: close })]));
    ov.appendChild(h("div", { class: "pv-note", text: "This is the page you are editing, unsaved changes included, at real page size and scaled to fit your screen." }));
    var stage = h("div", { class: "pv-stage" }), frame = h("iframe", { class: "pv-iframe", title: "Draft page", sandbox: "allow-same-origin" });
    frame.srcdoc = pv.html; stage.appendChild(frame); ov.appendChild(stage);
    [["desktop", "Desktop"], ["phone", "Phone"]].forEach(function (x) {
      seg.appendChild(h("button", { type: "button", "data-m": x[0], text: x[1], onclick: function () { mode = x[0]; fit(); } }));
    });
    function fit() {
      var W = stage.clientWidth, H = stage.clientHeight, vw = mode === "phone" ? 390 : 1440, s, w, hh;
      if (mode === "phone") { var ph = 844; s = Math.min(1, (H - 16) / ph); hh = ph; }
      else { s = Math.min(1, W / vw); hh = H / s; }
      w = vw;
      frame.style.width = w + "px"; frame.style.height = hh + "px";
      frame.style.transform = "scale(" + s + ")"; frame.style.transformOrigin = "top left";
      frame.style.left = Math.max(0, (W - w * s) / 2) + "px"; frame.style.top = mode === "phone" ? Math.max(0, (H - hh * s) / 2) + "px" : "0px";
      frame.className = "pv-iframe" + (mode === "phone" ? " phone" : "");
      Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.m === mode)); });
    }
    window.addEventListener("resize", fit);
    document.body.appendChild(ov); fit();
  }
  var FRIENDLY = { menu: "Home menu", presets: "Saved galleries", layout: "Photo layout", fashion: "Selected fashion", shows: "All shows", editorial: "Editorial", personal: "Personal work", brands: "Commercial", videos: "Video page", landing: "Home", seo: "SEO and contact" };
  // The page of the site that matches what is being edited, so the draft opens right there.
  function draftPath() {
    if (editing && ENT[tab]) return editing.origSlug ? ENT[tab].base + "/" + editing.origSlug : ENT[tab].base;
    return { fashion: "/fashion-shows", shows: "/fashion", editorial: "/editorial", personal: "/personal", brands: "/commercial", videos: "/video", landing: "/", menu: "/", seo: "/" }[tab] || "/";
  }
  function previewBase() { return cfg.previewBase || "https://" + WB + "." + cfg.repo.split("/")[1] + ".pages.dev"; }
  function ghJson(path, opts) {
    return api(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.message || ("GitHub returned " + r.status)); e.status = r.status; throw e; } return j; });
    });
  }
  function ensureDraft() {
    return api("/git/ref/heads/" + WB).then(function (r) {
      if (r.ok) return;
      if (r.status !== 404) throw new Error("GitHub returned " + r.status + " while checking the draft.");
      return ghJson("/git/ref/heads/" + cfg.branch).then(function (m) {
        return ghJson("/git/refs", { method: "POST", body: JSON.stringify({ ref: "refs/heads/" + WB, sha: m.object.sha }) });
      });
    });
  }
  function refreshDraft() {
    return Promise.all([ghJson("/git/ref/heads/" + WB), ghJson("/git/ref/heads/" + cfg.branch)]).then(function (r) {
      D.head = r[0].object.sha; D.main = r[1].object.sha;
      if (D.head === D.main) return { ahead_by: 0, behind_by: 0, files: [] };
      return ghJson("/compare/" + encodeURIComponent(cfg.branch) + "..." + encodeURIComponent(WB));
    }).then(function (c) {
      D.ahead = c.ahead_by || 0; D.behind = c.behind_by || 0;
      D.files = (c.files || []).map(function (f) { return f.filename; });
      if (!D.ahead && D.behind) {
        /* nothing unpublished, but the live site moved on (for example a code update): bring the draft up to date */
        return api("/git/refs/heads/" + WB, { method: "PATCH", body: JSON.stringify({ sha: D.main, force: true }) }).then(function () { D.head = D.main; D.behind = 0; D.loaded = true; pv.state = ""; renderDraft(); });
      }
      if (D.ahead && D.behind && !D.merging) {
        /* unpublished edits, and the live site got a code update: bring the update into the draft so the preview uses the same code */
        D.merging = true;
        return api("/merges", { method: "POST", body: JSON.stringify({ base: WB, head: cfg.branch, commit_message: "Bring site updates into the draft" }) }).then(function () { D.merging = false; return refreshDraft(); }, function () { D.merging = false; D.loaded = true; pv.state = ""; renderDraft(); watchPreview(); });
      }
      D.loaded = true; pv.state = ""; renderDraft(); watchPreview();
    }).catch(function (e) { D.loaded = true; D.error = e.message; renderDraft(); });
  }
  function areas() {
    var names = {}, media = 0;
    D.files.forEach(function (f) {
      var m = /^data\/(\w+)\.json$/.exec(f);
      if (m) names[FRIENDLY[m[1]] || m[1]] = 1; else if (/^(images|videos)\//.test(f)) media++;
    });
    var out = Object.keys(names);
    if (media) out.push(media + " new file" + (media > 1 ? "s" : ""));
    return out.join(", ");
  }
  function watchPreview() {
    clearTimeout(pv.timer);
    if (!D.ahead || !D.head) return;
    var tries = 0;
    (function tick() {
      fetch(previewBase() + "/_build.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) {
        var ok = !!(j && j.sha && j.sha === D.head);
        if (ok !== (pv.state === "ready") || !pv.state) { pv.state = ok ? "ready" : "building"; renderDraft(); }
        if (!ok && ++tries < 60) pv.timer = setTimeout(tick, 6000);
      });
    })();
  }
  function watchLive(sha) {
    liveWait = sha; renderDraft(); var tries = 0;
    (function tick() {
      fetch("/_build.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) {
        if (liveWait !== sha) return;
        if (j && j.sha === sha) { liveWait = ""; renderDraft(); }
        else if (++tries < 90) setTimeout(tick, 6000); else { liveWait = ""; renderDraft(); }
      });
    })();
  }
  function publish() {
    publishing = true; confirmPub = false; renderDraft();
    ghJson("/git/ref/heads/" + WB).then(function (d) {
      return ghJson("/git/refs/heads/" + cfg.branch, { method: "PATCH", body: JSON.stringify({ sha: d.object.sha, force: false }) }).catch(function (e) {
        if (e.status === 422) return ghJson("/merges", { method: "POST", body: JSON.stringify({ base: cfg.branch, head: WB, commit_message: "Publish draft" }) });
        throw e;
      });
    }).then(function () {
      return ghJson("/git/ref/heads/" + cfg.branch).then(function (m) {
        return api("/git/refs/heads/" + WB, { method: "PATCH", body: JSON.stringify({ sha: m.object.sha, force: true }) });
      });
    }).then(function () {
      publishing = false; noteMsg = "Published. The live site is up to date."; return refreshDraft().then(function () { watchLive(D.main); });
    }).catch(function (e) { publishing = false; noteMsg = ""; setStatus("Could not publish: " + e.message, true); refreshDraft(); });
  }
  function discard() {
    publishing = true; confirmDiscard = false; renderDraft();
    ghJson("/git/ref/heads/" + cfg.branch).then(function (m) {
      return ghJson("/git/refs/heads/" + WB, { method: "PATCH", body: JSON.stringify({ sha: m.object.sha, force: true }) });
    }).then(function () {
      try { sessionStorage.setItem("sajgal-note", "Draft reset to the live site."); } catch (x) {}
      dirty = {}; location.reload();
    }).catch(function (e) { publishing = false; setStatus("Could not discard: " + e.message, true); renderDraft(); });
  }
  function renderDraft() {
    var bar = $("#draftbar");
    bar.hidden = false; bar.innerHTML = "";
    var unsaved = Object.keys(dirty).some(function (k) { return dirty[k]; });
    var left = h("div", { class: "db-state" }), subs = [], tone = "ok", head = "";
    if (!D.loaded) { tone = "busy"; head = "Checking the draft…"; }
    else if (D.error) { tone = "err"; head = "Could not read the draft state: " + D.error; }
    else if (saving) { tone = "busy"; head = "Saving to the draft…"; }
    else if (publishing) { tone = "busy"; head = "Working…"; }
    else if (D.ahead) {
      areas() && subs.push("Changed: " + areas());
      if (pv.state === "ready") { tone = "warn"; head = "Draft is ready to preview. Not public yet."; }
      else { tone = "busy"; head = "Updating the draft preview… usually about a minute."; }
    } else if (liveWait) { tone = "busy"; head = "Publishing… the live site is updating, usually about a minute."; }
    else { head = noteMsg || "Draft and live site are the same"; }
    left.appendChild(h("span", { class: "db-dot " + (tone === "err" ? "warn" : tone) })); left.appendChild(h("strong", { text: head }));
    bar.className = "draftbar s-" + tone;
    if (unsaved) subs.push("You have edits that are not saved yet.");
    subs.forEach(function (t) { if (t) left.appendChild(h("span", { class: "db-sub", text: t })); });
    left.appendChild(h("button", { type: "button", class: "link db-check", text: "Check again", onclick: function () { refreshDraft(); } }));
    bar.appendChild(left);
    var right = h("div", { class: "db-actions" });
    var kind = meta(tab).kind, pb = $("#prevbtn");
    pb.hidden = !(kind === "photos" || (kind === "entries" && editing)); pb.onclick = openPreview;
    if (D.ahead && !publishing) {
      var dl = h("a", { class: "btn", href: previewBase() + draftPath(), target: "_blank", text: "Open draft site ↗" });
      dl.onclick = function () { dl.href = previewBase() + draftPath(); };
      right.appendChild(dl);
      if (confirmPub) {
        right.appendChild(h("span", { class: "db-ask", text: "Make these changes public on the live site?" }));
        right.appendChild(h("button", { type: "button", class: "btn primary", text: "Yes, publish", onclick: publish }));
        right.appendChild(h("button", { type: "button", class: "link", text: "Cancel", onclick: function () { confirmPub = false; renderDraft(); } }));
      } else if (confirmDiscard) {
        right.appendChild(h("span", { class: "db-ask", text: "Throw away all unpublished changes?" }));
        right.appendChild(h("button", { type: "button", class: "btn primary", text: "Yes, discard", onclick: discard }));
        right.appendChild(h("button", { type: "button", class: "link", text: "Cancel", onclick: function () { confirmDiscard = false; renderDraft(); } }));
      } else {
        right.appendChild(h("button", { type: "button", class: "btn primary", text: "Publish to live site", onclick: function () { confirmPub = true; renderDraft(); } }));
        right.appendChild(h("button", { type: "button", class: "link", text: "Discard draft", onclick: function () { confirmDiscard = true; renderDraft(); } }));
      }
    }
    bar.appendChild(right);
    $("#save").textContent = "Save to draft";
  }

  /* ---------- Grid (photos and videos) ---------- */
  function mediaEl(p, isVid) {
    var el, fallback = rawUrl(isVid ? p.src : (p.thumb || p.src));
    if (isVid) {
      el = document.createElement("video");
      el.muted = true; el.loop = true; el.playsInline = true; el.preload = "metadata";
      el.src = p.preview || (p.src.replace(/^\//, "") + "#t=0.1");
      if (p.poster) el.poster = (p.posterBlob && p.posterPreview) ? p.posterPreview : p.poster.replace(/^\//, "");
    } else {
      el = new Image(); el.alt = ""; el.loading = "lazy";
      el.src = p.preview || (p.thumb || p.src).replace(/^\//, "");
    }
    el.onerror = function () { el.onerror = null; if (!isVid || !el.poster) el.src = fallback; };
    return el;
  }
  function renderGrid() {
    var grid = $("#grid"), items = curItems(), m = meta(tab), isVid = m.kind === "videos";
    var capLabel = editing ? "Caption (optional)" : m.cap;
    var useLayout = view === "layout" && !isVid;
    grid.hidden = useLayout; $("#lay").hidden = !useLayout; if (!useLayout) lay = null;
    if (useLayout) { $("#empty").hidden = items.length > 0; if (items.length) renderLayout(); else { $("#lay").innerHTML = ""; } return; }
    grid.innerHTML = "";
    $("#empty").hidden = items.length > 0;
    items.forEach(function (p) {
      var li = h("li", { class: "card" + (isVid ? " isvid" : ""), "data-id": p.id });
      var ph = h("div", { class: "ph" }), el = mediaEl(p, isVid);
      ph.appendChild(el); li.appendChild(ph);
      if (isVid) {
        li.onmouseenter = function () { var r = el.play(); if (r && r.catch) r.catch(function () {}); };
        li.onmouseleave = function () { el.pause(); };
      }
      if (p.blob) li.appendChild(h("span", { class: "new", text: "New" }));
      li.appendChild(h("button", { type: "button", class: "del", "aria-label": "Remove", text: "×", onclick: function () {
        var list = curItems(), i = list.indexOf(p); if (i > -1) list.splice(i, 1);
        markDirty(); renderGrid();
      } }));
      if (isVid) {
        li.appendChild(h("button", { type: "button", class: "rep", text: "Replace", onclick: function () { replacing = p; $("#repfile").click(); } }));
        var n = items.indexOf(p) + 1;
        li.appendChild(h("span", { class: "colno", text: "Column " + (((n - 1) % 3) + 1) + (p.mobile ? " · phone version ✓" : " · no phone version") }));
        li.appendChild(h("button", { type: "button", class: "rep phone", text: p.mobile ? "Replace phone version" : "Add phone version", onclick: function () { phoneFor = p; $("#phonefile").click(); } }));
      } else {
        var cap = h("input", { type: "text", placeholder: capLabel, "aria-label": capLabel });
        cap.value = p.caption; cap.oninput = function () { p.caption = cap.value; markDirty(); };
        var alt = h("input", { type: "text", class: "alt", placeholder: "Alt text: describe the photo", "aria-label": "Alt text" });
        alt.value = p.alt; alt.oninput = function () { p.alt = alt.value; markDirty(); };
        li.appendChild(cap); li.appendChild(alt);
      }
      grid.appendChild(li);
    });
    if (sortGrid) { sortGrid.destroy(); sortGrid = null; }
    if (window.Sortable) {
      sortGrid = Sortable.create(grid, {
        animation: 150, ghostClass: "sortable-ghost", filter: "input,.del,.rep", preventOnFilter: false, disabled: true,
        onEnd: function () {
          var order = Array.prototype.map.call(grid.children, function (li) { return +li.dataset.id; }), list = curItems();
          var next = order.map(function (id) { return list.filter(function (p) { return p.id === id; })[0]; });
          list.length = 0; next.forEach(function (p) { list.push(p); });
          markDirty();
        }
      });
    }
  }

  /* ---------- Shows ---------- */
  function showStatus(s) {
    if (s.hidden) return "Hidden from the live site";
    return s.photos.length ? "Live · " + s.photos.length + " photo" + (s.photos.length > 1 ? "s" : "") : "Draft · add photos to publish";
  }
  function uniqueSlug(base, except) {
    var s = slug(base) === "file" ? ENT[tab].noun : slug(base), n = 2, cand = s;
    function taken(c) { return state[tab].some(function (x) { return x !== except && x.slug === c; }); }
    while (taken(cand)) cand = s + "-" + n++;
    return cand;
  }
  function renderShowList() {
    var box = $("#p-shows"), id = tab, E = ENT[id]; box.innerHTML = "";
    if (editing) { renderShowForm(box); return; }
    var form = h("form", { class: "newshow" });
    var inp = h("input", { type: "text", placeholder: E.placeholder, "aria-label": "New " + E.noun + " name" });
    form.appendChild(inp);
    form.appendChild(h("button", { type: "submit", class: "btn", text: "Add " + E.noun }));
    form.onsubmit = function (e) {
      e.preventDefault();
      var t = inp.value.trim(); if (!t) return;
      var s = showModel({ title: t, slug: "" });
      s.slug = uniqueSlug(t); s.origSlug = ""; s.isNew = true; s.autoSlug = true;
      state[id].unshift(s); markDirty(); openShow(s);
    };
    box.appendChild(form);
    var ul = h("ul", { class: "showrows", id: "showrows" });
    state[id].forEach(function (s) {
      var thumb = h("div", { class: "cv" });
      if (s.photos[0]) thumb.appendChild(mediaEl(s.photos[0], false));
      var li = h("li", { class: "showrow", "data-key": s.key }, [
        h("span", { class: "grab", "aria-hidden": "true", text: "⋮⋮" }), thumb,
        h("div", { class: "tx" }, [h("strong", { text: s.title || "Untitled" }), h("span", { class: "sub", text: E.base + "/" + s.slug }), h("span", { class: "st" + (s.photos.length && !s.hidden ? " live" : ""), text: showStatus(s) })]),
        h("button", { type: "button", class: "btn", text: s.hidden ? "Show on site" : "Hide", title: s.hidden ? "Put this back on the live site" : "Take this off the live site but keep it here", onclick: function () { s.hidden = !s.hidden; markDirty(); layout(); } }),
        h("button", { type: "button", class: "btn", text: "Edit", onclick: function () { openShow(s); } })
      ]);
      ul.appendChild(li);
    });
    box.appendChild(ul);
    if (!state[id].length) box.appendChild(h("p", { class: "empty", text: "No " + E.plural + " yet. Add one above." }));
    else box.appendChild(h("p", { class: "hint", text: E.listHint }));
    if (sortList) { sortList.destroy(); sortList = null; }
    if (window.Sortable) {
      sortList = Sortable.create(ul, {
        animation: 150, handle: ".grab", ghostClass: "sortable-ghost",
        onEnd: function () {
          var order = Array.prototype.map.call(ul.children, function (li) { return +li.dataset.key; });
          state[id] = order.map(function (k) { return state[id].filter(function (s) { return s.key === k; })[0]; });
          markDirty();
        }
      });
    }
  }
  function openShow(s) { editing = s; view = "text"; lay = null; setStatus(""); layout(); window.scrollTo(0, 0); }
  function closeShow() { editing = null; view = "text"; lay = null; layout(); }
  function autoTitle(s) { var t = s.title + " – " + ENT[tab].tail + " | Petr Šajgal"; return t.length <= 62 ? t : s.title + " | Petr Šajgal"; }
  function autoDesc(s) {
    if (s.description.trim()) return s.description.trim().replace(/\s+/g, " ");
    if (tab === "brands") return "Commercial and campaign photography for " + s.title + (s.date ? " (" + s.date + ")" : "") + " by Petr Šajgal, fashion photographer from Czechia.";
    var d = ""; if (/^\d{4}-\d{2}/.test(s.date)) { var p = s.date.split("-"); d = new Date(Date.UTC(+p[0], +p[1] - 1, 1)).toLocaleDateString("en-GB", { timeZone: "UTC", month: "long", year: "numeric" }); }
    return "Photos from " + s.title + (s.designer ? " by " + s.designer : "") + (s.location ? ", " + s.location : "") + (d ? " (" + d + ")" : "") + ": runway and backstage photography by Petr Šajgal.";
  }
  function renderShowForm(box) {
    var s = editing, upd = [], id = tab, E = ENT[id];
    box.appendChild(h("button", { type: "button", class: "link", text: "← " + E.all, onclick: closeShow }));
    var urlInput = h("input", { type: "text", readonly: "", "aria-label": "Web address", id: "slugin" }); urlInput.value = s.slug;
    var urlNote = h("small", { class: "note" });
    var changeBtn = null;
    function lockState() {
      var locked = !s.isNew && !s.unlocked;
      if (locked) urlInput.setAttribute("readonly", ""); else urlInput.removeAttribute("readonly");
      urlNote.textContent = locked ? "" : (s.origSlug ? "Changing the address breaks old links, so a redirect from the old address is added when you save." : "Filled in from the name. You can adjust it.");
    }
    if (!s.isNew) changeBtn = h("button", { type: "button", class: "link", text: "Change", onclick: function () { s.unlocked = true; lockState(); urlInput.focus(); if (changeBtn) changeBtn.hidden = true; } });
    urlInput.oninput = function () { s.autoSlug = false; };
    urlInput.onblur = function () { s.slug = uniqueSlug(urlInput.value || s.title, s); urlInput.value = s.slug; markDirty(); upd.forEach(function (f) { f(); }); };
    var title = textField(E.Noun + " name", s.title, function (v) {
      s.title = v;
      if (s.isNew && s.autoSlug !== false) { s.slug = uniqueSlug(v, s); urlInput.value = s.slug; }
      markDirty(); upd.forEach(function (f) { f(); });
    }, { wide: true, placeholder: E.namePh });
    var isShow = id === "shows";
    var dateInp = isShow
      ? textField("Date", /^\d{4}-\d{2}/.test(s.date) ? s.date.slice(0, 7) : s.date, function (v) { s.date = v; markDirty(); upd.forEach(function (f) { f(); }); }, { type: "month", placeholder: "YYYY-MM" })
      : textField("Year", s.date, function (v) { s.date = v; markDirty(); upd.forEach(function (f) { f(); }); }, { placeholder: "e.g. 2024" });
    var fields = h("div", { class: "fields" }, [
      title,
      h("div", { class: "fld wide" }, [h("span", { text: "Web address" }), h("div", { class: "urlrow" }, [h("span", { class: "pre", text: "sajgal.cz" + E.base + "/" }), urlInput, changeBtn]), urlNote]),
      isShow ? textField("Event or fashion week", s.event, function (v) { s.event = v; markDirty(); }, { placeholder: "e.g. Berlin Fashion Week" }) : textField("One-line summary", s.summary, function (v) { s.summary = v; markDirty(); }, { wide: true, placeholder: "e.g. Autumn campaign, Prague", note: "Shown under the brand's photos on the Commercial page." }),
      isShow ? null : textField("Brand website", s.website, function (v) { s.website = v; markDirty(); }, { wide: true, placeholder: "e.g. un-titled.org", note: "Shown as a link on the brand page. Links to the client's site help both of you in search." }),
      isShow ? textField("Designer or brand", s.designer, function (v) { s.designer = v; markDirty(); upd.forEach(function (f) { f(); }); }) : null,
      isShow ? textField("Location", s.location, function (v) { s.location = v; markDirty(); upd.forEach(function (f) { f(); }); }, { placeholder: "e.g. Berlin" }) : null,
      dateInp,
      textField("Article link (optional)", s.article, function (v) { s.article = v; markDirty(); }, { wide: true, placeholder: "https://www.elle.cz/…", note: "Where your photos were published. Shown as a link under the title." }),
      textField("Article link text", s.articleLabel, function (v) { s.articleLabel = v; markDirty(); }, { wide: true, placeholder: "Read the article" }),
      textField("Description", s.description, function (v) { s.description = v; markDirty(); upd.forEach(function (f) { f(); }); }, { area: true, rows: 5, wide: true, note: E.descNote })
    ]);
    lockState();
    var vis = h("div", { class: "vis" }), visBtn = h("button", { type: "button", class: "btn" }), visTxt = h("span", { class: "hint" });
    function paintVis() {
      vis.className = "vis" + (s.hidden ? " off" : "");
      visBtn.textContent = s.hidden ? "Show on the live site" : "Hide from the live site";
      visTxt.textContent = s.hidden ? "Hidden: visitors and Google do not see this " + E.noun + ", but it stays here in the admin." : "Visible on the live site once it has photos.";
    }
    visBtn.onclick = function () { s.hidden = !s.hidden; markDirty(); paintVis(); };
    vis.appendChild(visBtn); vis.appendChild(visTxt); paintVis();
    box.appendChild(vis);
    box.appendChild(fields);

    var st = textField("Title in Google (optional)", s.seoTitle, function (v) { s.seoTitle = v; markDirty(); upd.forEach(function (f) { f(); }); }, { wide: true });
    var sd = textField("Description in Google (optional)", s.seoDescription, function (v) { s.seoDescription = v; markDirty(); upd.forEach(function (f) { f(); }); }, { area: true, rows: 3, wide: true });
    var stc = h("span", { class: "ctr" }), sdc = h("span", { class: "ctr" });
    st.appendChild(stc); sd.appendChild(sdc);
    var sn = snippet("sajgal.cz › " + E.base.slice(1) + " › " + s.slug, function () { return s.seoTitle.trim() || autoTitle(s); }, function () { return s.seoDescription.trim() || autoDesc(s); });
    function refresh() {
      st.input.placeholder = autoTitle(s); sd.input.placeholder = autoDesc(s);
      var a = counter((s.seoTitle.trim() || autoTitle(s)).length, 30, 60), b = counter((s.seoDescription.trim() || autoDesc(s)).length, 70, 155);
      stc.textContent = a.text; stc.className = a.cls; sdc.textContent = b.text; sdc.className = b.cls;
      sn.update();
    }
    upd.push(refresh); refresh();
    box.appendChild(h("details", { class: "seo-d" }, [h("summary", { text: "Search appearance" }), h("p", { class: "note", text: "Leave blank and a good title and description are written from the fields above." }), st, sd, sn]));

    var actions = h("div", { class: "show-actions" });
    if (!s.isNew) actions.appendChild(h("a", { href: E.base + "/" + s.slug, target: "_blank", rel: "noopener", class: "link", text: "View page ↗" }));
    var del = h("button", { type: "button", class: "link danger", text: "Delete " + E.noun });
    var armed = false, timer = null;
    del.onclick = function () {
      if (!armed) { armed = true; del.textContent = "Click again to delete this " + E.noun; timer = setTimeout(function () { armed = false; del.textContent = "Delete " + E.noun; }, 4000); return; }
      clearTimeout(timer);
      if (s.origSlug) deletedSlugs[id].push(s.origSlug);
      state[id] = state[id].filter(function (x) { return x !== s; });
      markDirty(); closeShow();
    };
    actions.appendChild(del);
    box.appendChild(actions);
    box.appendChild(h("h2", { class: "ph2", text: "Photos in this " + E.noun }));
  }


  /* ---------- Video page (Instagram reels) ---------- */
  function igParse(text) {
    var m = /instagram\.com\/(?:[^\/?#"'\s]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/.exec(String(text || ""));
    if (!m) return null;
    var who = /A post shared by ([^<(]+?)\s*\(@/.exec(String(text));
    return { id: m[2], link: "https://www.instagram.com/" + (m[1] === "p" ? "p" : "reel") + "/" + m[2] + "/", name: who ? who[1].trim() : "" };
  }
  function renderMenu() {
    var box = $("#p-menu"), id = "menu"; box.innerHTML = "";
    box.appendChild(h("h2", { class: "sec", text: "Menu" }));
    box.appendChild(h("p", { class: "hint", text: "The words on the home page, from top to bottom. Drag to reorder. Hide link takes a section off the home page only: its page stays online and reachable by its address. Unpublish removes the whole section from the live site (pages, menu link and sitemap); its address then sends visitors to the home page. Your photos stay in the admin." }));
    var ul = h("ul", { class: "showrows menurows" });
    state[id].forEach(function (m) {
      var off = m.hidden || m.unpub;
      var stText = m.unpub ? "Unpublished: not on the live site" : m.hidden ? "Link hidden on the home page (page still online)" : "Shown on the home page" + (m.key === "video" ? " (when there are videos)" : "");
      ul.appendChild(h("li", { class: "showrow" + (off ? " off" : ""), "data-key": m.key }, [
        h("span", { class: "grab", "aria-hidden": "true", text: "⋮⋮" }),
        h("div", { class: "tx" }, [h("strong", { text: m.label }), h("span", { class: "sub", text: m.url }), h("span", { class: "st" + (off ? "" : " live"), text: stText })]),
        h("button", { type: "button", class: "btn", text: m.hidden && !m.unpub ? "Show link" : "Hide link", disabled: m.unpub ? "" : null, onclick: function () { m.hidden = !m.hidden; dirty.menu = true; markDirty(); renderMenu(); } }),
        h("button", { type: "button", class: "btn", text: m.unpub ? "Publish again" : "Unpublish", onclick: function () { m.unpub = !m.unpub; if (!m.unpub) m.hidden = false; dirty.menu = true; markDirty(); renderMenu(); } })
      ]));
    });
    box.appendChild(ul);
    if (sortList) { sortList.destroy(); sortList = null; }
    if (window.Sortable) sortList = Sortable.create(ul, { animation: 150, handle: ".grab", ghostClass: "sortable-ghost", onEnd: function () {
      var order = Array.prototype.map.call(ul.children, function (li) { return li.dataset.key; });
      state[id] = order.map(function (k) { return state[id].filter(function (m) { return m.key === k; })[0]; }); dirty.menu = true; markDirty(); renderMenu();
    } });
  }
  // One-off: the Worker copies every photo and clip from the repository into R2, then data/media.json is switched to photos:true.
  function moveToCloudflare(say) {
    var c = mediaCfg(); if (!c) return Promise.reject(new Error("Save the upload address and password first."));
    return ghJson("/git/trees/" + encodeURIComponent(WB) + "?recursive=1").then(function (t) {
      if (t.truncated) throw new Error("The file list is too long to read in one go.");
      var paths = t.tree.filter(function (e) { return e.type === "blob" && /^(images|videos)\//.test(e.path) && /\.(jpe?g|png|webp|gif|svg|avif|mp4|webm)$/i.test(e.path); }).map(function (e) { return e.path; });
      if (!paths.length) throw new Error("No photos found to move.");
      var done = 0, failed = [], i = 0;
      function next() {
        if (i >= paths.length) return Promise.resolve();
        var batch = paths.slice(i, i + 8); i += 8;
        function go(list, tries) {
          return mediaCall("/import", { method: "POST", body: JSON.stringify({ ref: WB, paths: list }) }).then(function (r) {
            done += r.done.length;
            var bad = r.failed.map(function (f) { return f.key; });
            if (bad.length && tries < 2) return new Promise(function (res) { setTimeout(res, 1500); }).then(function () { return go(bad, tries + 1); });
            r.failed.forEach(function (f) { failed.push(f); });
          }).catch(function (e) { if (tries < 2) return new Promise(function (res) { setTimeout(res, 1500); }).then(function () { return go(list, tries + 1); }); list.forEach(function (k) { failed.push({ key: k, why: e.message || String(e) }); }); });
        }
        return go(batch, 0).then(function () { say("Copying… " + Math.min(i, paths.length) + " of " + paths.length + " files"); return next(); });
      }
      return next().then(function () {
        if (failed.length) return { failed: failed, text: "Copied " + done + " of " + paths.length + " files. " + failed.length + " failed, so nothing was switched. First problem: " + failed[0].key + " (" + failed[0].why + "). Press the button again to retry." };
        say("Switching the draft to the new storage…");
        return api("/contents/data/media.json?ref=" + encodeURIComponent(WB)).then(function (r) {
          if (r.status === 404) return { sha: null, data: {} };
          return r.json().then(function (j) { var d = {}; try { d = JSON.parse(textFromB64(j.content)); } catch (e) {} return { sha: j.sha, data: d || {} }; });
        }).then(function (cur) {
          var base = String(cur.data.base || mediaBase || "").replace(/\/+$/, "");
          if (!base) throw new Error("The storage address is not known yet. Press Save and test first.");
          var next = Object.assign({}, cur.data, { base: base, photos: true });
          return put("data/media.json", b64FromText(JSON.stringify(next, null, 2) + "\n"), "Photos now served from Cloudflare storage", cur.sha).then(function () { mediaBase = base; mediaPhotos = true; refreshDraft(); layout(); return { failed: [], text: "All " + done + " files copied. The draft now serves photos from Cloudflare. Check the draft, then Publish." }; });
        });
      });
    });
  }
  function openCloudflare() {
    var c = mediaCfg() || {}, meter = h("p", { class: "msg", role: "status" });
    var url = h("input", { type: "url", value: c.url || "", placeholder: "https://sajgal-uploads.<your-name>.workers.dev" });
    var sec = h("input", { type: "password", value: c.secret || "", placeholder: "Upload password", autocomplete: "off" });
    var test = h("button", { type: "button", class: "btn primary", text: "Save and test" });
    var off = h("button", { type: "button", class: "link danger", text: "Remove from this device" });
    function show() {
      meter.className = "msg";
      if (!mediaCfg()) { meter.textContent = "Not set up: videos up to " + MAX_VIDEO_MB + " MB are stored with the site."; return; }
      meter.textContent = "Checking storage…";
      mediaCall("/status").then(function (s) {
        var used = s.used + s.reserved, pct = Math.min(100, Math.round(used / s.cap * 100));
        meter.className = "msg" + (pct >= 85 ? " err" : "");
        ensureMediaBase(s.base).catch(function () {});
        meter.textContent = "Connected. Big-video storage: " + mb(used) + " of " + mb(s.cap) + " used (" + pct + "%). Uploads are refused beyond the limit. Largest file: " + mb(s.maxFile) + ".";
      }).catch(function (e) { meter.className = "msg err"; meter.textContent = e.message || String(e); });
    }
    test.onclick = function () {
      try { localStorage.setItem(MKEY, JSON.stringify({ url: url.value.trim(), secret: sec.value })); } catch (e) {}
      show(); migShow();
    };
    off.onclick = function () { try { localStorage.removeItem(MKEY); } catch (e) {} url.value = ""; sec.value = ""; show(); };
    var mig = h("button", { type: "button", class: "btn", text: "Move photos to Cloudflare storage" }), migMsg = h("p", { class: "msg", role: "status" });
    function migShow() {
      mig.hidden = mediaPhotos || !mediaCfg();
      migMsg.className = "msg";
      migMsg.textContent = mediaPhotos ? "Photos are stored on Cloudflare (" + mediaBase + "). New photos go there automatically." : (mediaCfg() ? "Photos are still stored with the site on GitHub." : "");
    }
    mig.onclick = function () {
      mig.disabled = true; migMsg.className = "msg"; migMsg.textContent = "Listing files…";
      moveToCloudflare(function (t) { migMsg.textContent = t; }).then(function (r) {
        mig.disabled = false; migShow();
        if (r) { migMsg.className = r.failed.length ? "msg err" : "msg"; migMsg.textContent = r.text; }
      }).catch(function (e) { mig.disabled = false; migMsg.className = "msg err"; migMsg.textContent = e.message || String(e); });
    };
    var body = h("div", { class: "pk-body mediabody" }, [
      h("p", { class: "hint", text: "For big videos (50 to 150 MB). They are stored on your own Cloudflare storage, which has a hard size limit, instead of on GitHub. Paste the upload address and password once. They stay in this browser only." }),
      h("label", { class: "fld wide" }, [h("span", { text: "Upload address" }), url]),
      h("label", { class: "fld wide" }, [h("span", { text: "Upload password" }), sec]),
      h("div", {}, [test, off]), meter,
      h("h3", { class: "sec", text: "Photos" }), h("div", {}, [mig]), migMsg]);
    modal("Cloudflare login", body, function (close) { return [h("button", { type: "button", class: "btn", text: "Done", onclick: close })]; }); show(); migShow();
  }
  function renderReels() {
    var box = $("#p-reels"), list = state[tab]; box.innerHTML = "";
    var paste = h("textarea", { rows: "2", placeholder: "Paste an Instagram link, or the whole embed code from Instagram", "aria-label": "Instagram link or embed code" });
    var add = h("button", { type: "button", class: "btn primary", text: "Add video" });
    var msg = h("span", { class: "msg", role: "status" });
    add.onclick = function () {
      var r = igParse(paste.value);
      if (!r) { msg.className = "msg err"; msg.textContent = "That does not look like an Instagram post or reel link."; return; }
      if (list.some(function (v) { return v.ig && igParse(v.ig) && igParse(v.ig).id === r.id; })) { msg.className = "msg err"; msg.textContent = "That video is already in the list."; return; }
      list.unshift({ id: ++uid, ig: r.link, title: r.name, date: "", thumb: "", client: "", role: "", text: "", article: "", articleLabel: "", video: "" });
      paste.value = ""; msg.textContent = ""; markDirty(); renderReels();
    };
    var upl = h("button", { type: "button", class: "btn", text: "Upload video file" }), upf = h("input", { type: "file", accept: "video/mp4,video/webm,.mp4,.webm", hidden: "" });
    upl.onclick = function () { upf.click(); };
    upf.onchange = function () {
      var f = upf.files[0]; upf.value = ""; if (!f) return;
      var big = !!mediaCfg(), e = checkVideo(f, big); if (e) { msg.className = "msg err"; msg.textContent = e; return; }
      msg.className = "msg"; msg.textContent = "Preparing video…";
      var base = slug(f.name) + "-" + stamp();
      posterOf(f).then(function (pb) {
        var nv = { id: ++uid, ig: "", title: f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "), date: "", thumb: "", client: "", role: "", text: "", article: "", articleLabel: "", video: "/videos/video/" + base + (f.type === "video/webm" ? ".webm" : ".mp4"), videoBlob: f };
        if (pb) { nv.thumb = "/images/video/" + base + ".jpg"; nv.thumbBlob = pb; nv.preview = URL.createObjectURL(pb); }
        if (!big) { list.unshift(nv); markDirty(); renderReels(); return; }
        msg.textContent = "Uploading 0%…";
        bigUpload(f, function (p) { msg.textContent = "Uploading " + p + "%…"; }).then(function (r) {
          nv.video = "/r2/" + r.key; delete nv.videoBlob; return ensureMediaBase(r.url.slice(0, r.url.length - r.key.length - 1)).then(function () { list.unshift(nv); markDirty(); renderReels(); });
        }).catch(function (er) { msg.className = "msg err"; msg.textContent = er.message || String(er); });
      });
    };
    box.appendChild(h("div", { class: "reeladd" }, [h("label", { class: "fld wide" }, [h("span", { text: "New video: paste an Instagram link, or upload the original file" }), paste]), h("div", { class: "reelbtn" }, [add, upl, upf, msg])]));
    var ul = h("ul", { class: "reelrows", id: "reelrows" });
    list.forEach(function (v) {
      var row = {}, thumb = h("div", { class: "rthumb", tabindex: "0", title: "Click to choose an image or video. Or drop a file here, or paste a screenshot while this row is selected." });
      var file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v", hidden: "" });
      function paint() {
        thumb.innerHTML = "";
        if (v.thumb) { var im = new Image(); im.alt = ""; im.src = v.preview || v.thumb.replace(/^\//, ""); im.onerror = function () { im.onerror = null; im.src = rawUrl(v.thumb); }; thumb.appendChild(im); }
        thumb.appendChild(h("span", { class: "rt-label", text: v.thumb ? "Change" : "Add thumbnail" }));
        thumb.appendChild(file);
      }
      function setThumb(blob) {
        var id = (igParse(v.ig) || { id: "video" }).id;
        v.thumb = "/images/video/" + id + "-" + stamp() + ".jpg"; v.thumbBlob = blob; v.preview = URL.createObjectURL(blob);
        markDirty(); paint();
      }
      function useFile(f) {
        if (!f) return;
        if (/^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name)) {
          setStatus("Taking a still from the video…");
          posterOf(f).then(function (b) { if (b) { setThumb(b); setStatus("Thumbnail set from the video."); } else setStatus("That video could not be read. Try a screenshot instead.", true); });
        } else if (/^image\//.test(f.type)) {
          createImageBitmap(f).then(function (bmp) { return scaled(bmp, 1920, 0.9); }).then(function (r) { setThumb(r.blob); setStatus(""); })
            .catch(function () { setStatus("That image could not be read.", true); });
        } else setStatus("Use an image (JPG, PNG, WebP) or a video (MP4, MOV).", true);
      }
      file.onchange = function () { var f = file.files[0]; file.value = ""; useFile(f); };
      row.useFile = useFile;
      thumb.onclick = function () { file.click(); };
      paint();
      var title = textField("Title", v.title, function (x) { v.title = x; markDirty(); }, { placeholder: "e.g. ELLE Czech, MBPFW SS27" });
      var date = textField("Date (optional)", v.date, function (x) { v.date = x; markDirty(); }, { type: "date", note: "Helps Google list the video." });
      var client = textField("Client", v.client, function (x) { v.client = x; markDirty(); }, { placeholder: "e.g. ELLE Czech" });
      var role = textField("Your role", v.role, function (x) { v.role = x; markDirty(); }, { placeholder: "e.g. Photography & video" });
      var text = textField("Short text (shown for the first video)", v.text, function (x) { v.text = x; markDirty(); }, { placeholder: "One or two lines about the shoot" });
      var art = textField("Article link (optional)", v.article, function (x) { v.article = x; markDirty(); }, { placeholder: "https://www.elle.cz/…" });
      var artl = textField("Article button text", v.articleLabel, function (x) { v.articleLabel = x; markDirty(); }, { placeholder: "Read the article" });
      var igIn = textField("Instagram link (optional)", v.ig, function (x) { v.ig = x.trim(); markDirty(); }, { placeholder: "https://www.instagram.com/reel/…" });
      var vfile = h("input", { type: "file", accept: "video/mp4,video/webm,.mp4,.webm", hidden: "" });
      var vbtn = h("button", { type: "button", class: "btn", text: v.video ? "Replace video file" : "Upload video file" });
      vbtn.onclick = function () { vfile.click(); };
      vfile.onchange = function () {
        var f = vfile.files[0]; vfile.value = ""; if (!f) return;
        var big = !!mediaCfg(), e = checkVideo(f, big); if (e) { setStatus(e, true); return; }
        var base = slug(f.name) + "-" + stamp(), old = mediaKeyOf(v.video);
        function done() { if (!v.thumb) { posterOf(f).then(function (pb) { if (pb) setThumb(pb); renderReels(); }); } else renderReels(); }
        if (!big) { v.video = "/videos/video/" + base + (f.type === "video/webm" ? ".webm" : ".mp4"); v.videoBlob = f; markDirty(); done(); return; }
        setStatus("Uploading 0%…");
        bigUpload(f, function (p) { setStatus("Uploading " + p + "%…"); }).then(function (r) {
          if (old) pendingVidDel.push(old); v.video = "/r2/" + r.key; delete v.videoBlob; return ensureMediaBase(r.url.slice(0, r.url.length - r.key.length - 1)).then(function () { markDirty(); setStatus("Uploaded. Save to publish it on the draft."); done(); });
        }).catch(function (er) { setStatus(er.message || String(er), true); });
      };
      var vinfo = h("span", { class: "msg", text: v.video ? "Plays on your site: " + v.video.split("/").pop() : "No file: the Instagram player is used." });
      var link = h("span");
      var del = h("button", { type: "button", class: "link danger", text: "Remove" });
      var armed = false, t = null;
      del.onclick = function () {
        if (!armed) { armed = true; del.textContent = "Click again to remove"; t = setTimeout(function () { armed = false; del.textContent = "Remove"; }, 4000); return; }
        clearTimeout(t); var i = list.indexOf(v); if (i > -1) list.splice(i, 1); if (mediaKeyOf(v.video)) pendingVidDel.push(mediaKeyOf(v.video)); markDirty(); renderReels();
      };
      var li = h("li", { class: "reelrow", "data-id": v.id, tabindex: "-1" }, [h("span", { class: "grab", "aria-hidden": "true", text: "⋮⋮" }), thumb, h("div", { class: "rfields" }, [title, date, h("div", { class: "rvid" }, [vbtn, vfile, vinfo]), igIn, client, role, text, art, artl, h("div", { class: "rlinks" }, [link, del])])]);
      li.ondragover = function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, "Files") > -1) { e.preventDefault(); li.classList.add("dropping"); } };
      li.ondragleave = function () { li.classList.remove("dropping"); };
      li.ondrop = function (e) { li.classList.remove("dropping"); var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) { e.preventDefault(); row.useFile(f); } };
      li.onpaste = function (e) { var it = Array.prototype.filter.call((e.clipboardData && e.clipboardData.items) || [], function (x) { return x.kind === "file"; })[0]; if (it) { e.preventDefault(); row.useFile(it.getAsFile()); } };
      thumb.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } };
      ul.appendChild(li);
    });
    box.appendChild(ul);
    if (!list.length) box.appendChild(h("p", { class: "empty", text: "No videos yet. Paste an Instagram link above." }));
    else box.appendChild(h("p", { class: "hint", text: "Thumbnail: click it and choose the video file (a full-resolution still is taken automatically) or a screenshot. You can also drop a file on the row, or click the row and paste a screenshot. Instagram only loads when a visitor clicks a video, so the page stays fast." }));
    if (window.Sortable) {
      Sortable.create(ul, { animation: 150, handle: ".grab", ghostClass: "sortable-ghost", onEnd: function () {
        var order = Array.prototype.map.call(ul.children, function (li) { return +li.dataset.id; });
        state[tab] = order.map(function (id) { return list.filter(function (x) { return x.id === id; })[0]; }); markDirty();
      } });
    }
  }

  /* ---------- SEO tab ---------- */
  function effective(key, f) { var o = state.seo.pages[key] || {}; return (o[f] || "").trim() || DEFAULTS[key][f === "title" ? 0 : 1]; }
  function renderSeo() {
    var box = $("#p-seo"); box.innerHTML = ""; seoRefresh = [];
    var S = state.seo, site = S.site;
    box.appendChild(h("h1", { class: "pg-title", text: "SEO and contact details" }));
    function setSite(k) { return function (v) { site[k] = v; markDirty(); }; }

    var health = h("section", { class: "seo-health" });
    box.appendChild(health);
    function renderHealth() {
      health.innerHTML = "";
      var notes = [], noAlt = 0, lists = [state.fashion, state.editorial, state.personal].concat(state.shows.map(function (s) { return s.photos; }), state.brands.map(function (s) { return s.photos; }));
      lists.forEach(function (l) { (l || []).forEach(function (p) { if (!p.alt.trim()) noAlt++; }); });
      PAGES.forEach(function (pg) {
        var t = effective(pg.key, "title").length, d = effective(pg.key, "description").length;
        if (t > 60) notes.push([false, pg.label + ": title is " + t + " characters, Google cuts it at about 60."]);
        if (d > 155) notes.push([false, pg.label + ": description is " + d + " characters, Google cuts it at about 155."]);
      });
      [["shows", "show", "All shows"], ["brands", "brand", "Commercial"]].forEach(function (g) {
        var list = state[g[0]], live = list.filter(function (s) { return s.photos.length; }), nodesc = live.filter(function (s) { return !s.description.trim(); }).length, drafts = list.length - live.length;
        if (nodesc) notes.push([false, nodesc + " live " + g[1] + (nodesc > 1 ? "s have" : " has") + " no description text. Add two or three sentences in the " + g[2] + " tab."]);
        if (drafts) notes.push([true, drafts + " " + g[1] + (drafts > 1 ? "s have" : " has") + " no photos yet and stay hidden from visitors and Google."]);
      });
      notes.push([noAlt === 0, noAlt ? noAlt + " photo" + (noAlt > 1 ? "s have" : " has") + " no alt text. A description is written automatically from the show or caption; your own wording is better for image search." : "Every photo has alt text."]);
      if (!notes.some(function (n) { return !n[0]; })) notes.unshift([true, "Titles and descriptions are within Google's limits."]);
      health.appendChild(h("h2", { text: "Check" }));
      health.appendChild(h("ul", {}, notes.map(function (n) { return h("li", { class: n[0] ? "ok" : "warn", text: (n[0] ? "✓ " : "! ") + n[1] }); })));
    }
    seoRefresh.push(renderHealth); renderHealth();

    var shareImg = h("img", { class: "ogprev", alt: "Share image preview" });
    shareImg.src = S.ogPreview || (site.ogImage || "/images/og.jpg").replace(/^\//, "");
    shareImg.onerror = function () { shareImg.onerror = null; shareImg.src = rawUrl(site.ogImage || "/images/og.jpg"); };
    var ogFile = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: "" });
    ogFile.onchange = function () {
      var f = ogFile.files[0]; ogFile.value = ""; if (!f) return;
      cropOg(f).then(function (b) {
        S.ogBlob = b; S.ogPreview = URL.createObjectURL(b); site.ogImage = "/images/og-" + stamp() + ".jpg";
        shareImg.src = S.ogPreview; markDirty();
      });
    };
    box.appendChild(h("section", { class: "seo-card" }, [
      h("h2", { text: "Site" }),
      h("div", { class: "fields" }, [
        textField("Your name", site.name, setSite("name")),
        textField("What you do (one short phrase)", site.tagline, setSite("tagline"), { note: "Used in the hidden heading on the home page and in search results, e.g. “Fashion photographer”." }),
        textField("Email", site.email, setSite("email")),
        textField("Country", site.country, setSite("country")),
        textField("Instagram username", site.instagram, setSite("instagram")),
        textField("Reddit username", site.reddit, setSite("reddit")),
        textField("Website address", site.url, setSite("url"), { wide: true, note: "Only change this if the domain changes. Used in the sitemap and for share links." }),
        textField("Media address (optional)", site.mediaUrl || "", setSite("mediaUrl"), { wide: true, placeholder: "e.g. https://media.sajgal.cz", note: "Leave empty to serve photos and videos from the site itself. Fill it in only if you later move media to separate storage such as Cloudflare R2." }),
        textField("Bio (shown on the Contact page)", (site.bio || []).join("\n\n"), function (v) { site.bio = v.split(/\n\s*\n/).map(function (x) { return x.trim(); }).filter(Boolean); markDirty(); }, { area: true, rows: 7, wide: true, note: "Also used by Google to understand who you are. A blank line starts a new paragraph." })
      ]),
      h("div", { class: "fld wide" }, [h("span", { text: "Share image" }), h("div", { class: "ogrow" }, [shareImg, h("div", {}, [
        h("p", { class: "note", text: "Shown when a link to the site is shared on WhatsApp, Instagram, LinkedIn or Facebook, and used on pages without their own photo. Cropped to 1200 × 630." }),
        h("label", { class: "btn" }, ["Change image", ogFile])])])])
    ]));

    PAGES.forEach(function (pg) {
      var o = S.pages[pg.key] = S.pages[pg.key] || {};
      var ti = textField("Title", o.title || "", function (v) { o.title = v; markDirty(); r(); }, { wide: true });
      var de = textField("Description", o.description || "", function (v) { o.description = v; markDirty(); r(); }, { area: true, rows: 3, wide: true });
      var tc = h("span", { class: "ctr" }), dc = h("span", { class: "ctr" });
      ti.appendChild(tc); de.appendChild(dc);
      ti.input.placeholder = DEFAULTS[pg.key][0]; de.input.placeholder = DEFAULTS[pg.key][1];
      var sn = snippet("sajgal.cz" + (pg.url === "/" ? "" : " › " + pg.url.slice(1)), function () { return effective(pg.key, "title"); }, function () { return effective(pg.key, "description"); });
      function r() {
        var a = counter(effective(pg.key, "title").length, 30, 60), b = counter(effective(pg.key, "description").length, 70, 155);
        tc.textContent = a.text; tc.className = a.cls; dc.textContent = b.text; dc.className = b.cls; sn.update(); renderHealth();
      }
      r();
      box.appendChild(h("section", { class: "seo-card" }, [h("h2", {}, [pg.label, h("small", { text: " " + pg.url })]), ti, de, sn]));
    });

    box.appendChild(h("section", { class: "seo-card" }, [
      h("h2", { text: "After the site is live" }),
      h("ol", { class: "steps" }, [
        h("li", { text: "Open Google Search Console, add sajgal.cz as a domain property, and verify it with the DNS record it gives you (you already use Cloudflare for DNS)." }),
        h("li", { text: "Under Sitemaps, submit sitemap.xml. It lists every page and photo, and updates itself when you save here." }),
        h("li", { text: "Under Pages, check which old addresses had visitors, and confirm they now redirect." })
      ])
    ]));
  }


  /* ---------- Deliveries: private client galleries on gallery.sajgal.cz ---------- */
  var DL_DAYS = [[1, "1 day"], [3, "3 days"], [7, "7 days"], [30, "30 days"], [null, "Until I delete it"]];
  var dlInfo = null, dlRunning = false;
  var CRC_T = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crcUpdate(prev, u8) { var c = prev ^ 0xffffffff; for (var i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function dlDate(ms) { return new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
  function dlExpiry(g) {
    if (g.expiresAt == null) return "no expiry";
    var left = g.expiresAt - Date.now();
    if (left <= 0) return "expired (removed within the hour)";
    var d = Math.floor(left / 864e5), hr = Math.floor(left % 864e5 / 36e5);
    return "expires in " + (d ? d + " d " : "") + hr + " h (" + dlDate(g.expiresAt) + ")";
  }
  function dlType(f) {
    if (f.type) return f.type;
    var e = (f.name.split(".").pop() || "").toLowerCase();
    return { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", avif: "image/avif", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg", flac: "audio/flac" }[e] || "application/octet-stream";
  }
  function vmeta(file) {
    return new Promise(function (res) {
      var v = document.createElement("video"), url = URL.createObjectURL(file), done = false;
      function fin(o) { if (done) return; done = true; URL.revokeObjectURL(url); res(o); }
      v.preload = "metadata"; v.muted = true;
      v.onloadedmetadata = function () { fin({ dur: Math.round(v.duration || 0), w: v.videoWidth, h: v.videoHeight }); };
      v.onerror = function () { fin({}); };
      setTimeout(function () { fin({}); }, 8000);
      v.src = url;
    });
  }
  // Small previews are made here, in the browser: grid (600 px) and, for big photos, a 2000 px version for full screen.
  function dlPreviews(file) {
    var type = dlType(file);
    if (/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) {
      return createImageBitmap(file).then(function (bmp) {
        return scaled(bmp, 600, 0.8).then(function (t) {
          var big = file.size > 2.5e6 && Math.max(bmp.width, bmp.height) > 1400;
          return (big ? scaled(bmp, 2000, 0.85) : Promise.resolve(null)).then(function (v) { return { w: bmp.width, h: bmp.height, t: t.blob, v: v && v.blob }; });
        });
      }).catch(function () { return {}; });
    }
    if (/^audio\//.test(type)) return vmeta(file).then(function (m) { return { dur: (m && m.dur) || 0 }; }, function () { return {}; });
    if (/^video\/(mp4|webm|quicktime)$/.test(type)) {
      return Promise.all([vmeta(file), posterOf(file)]).then(function (r) {
        var m = r[0], poster = r[1];
        if (!poster) return m;
        return createImageBitmap(poster).then(function (bmp) { return scaled(bmp, 900, 0.8); }).then(function (t) { m.t = t.blob; return m; }).catch(function () { return m; });
      });
    }
    return Promise.resolve({});
  }
  function dlRetry(fn, tries) {
    return fn().catch(function (e) {
      if (tries <= 0) throw e;
      return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return dlRetry(fn, tries - 1); });
    });
  }
  // Uploads one original (single request, or 10 MB parts for big files) and returns its CRC32.
  function dlUploadOriginal(id, n, file, type, onBytes) {
    var base = "/dl/" + id + "/o/" + n, crc = 0, info = dlInfo;
    if (file.size <= info.singleMax) {
      return file.arrayBuffer().then(function (buf) {
        crc = crcUpdate(0, new Uint8Array(buf));
        return dlRetry(function () { return mediaCall(base + "?type=" + encodeURIComponent(type), { method: "PUT", body: buf }); }, 2).then(function () { onBytes(file.size); return crc; });
      });
    }
    return mediaCall(base + "/start?type=" + encodeURIComponent(type), { method: "POST" }).then(function (s) {
      var parts = [], pn = 0, off = 0, ps = s.part || info.part;
      function next() {
        if (off >= file.size) return mediaCall(base + "/complete", { method: "POST", body: JSON.stringify({ uploadId: s.uploadId, parts: parts }) }).then(function () { return crc; });
        return file.slice(off, off + ps).arrayBuffer().then(function (buf) {
          crc = crcUpdate(crc, new Uint8Array(buf)); pn++; var my = pn;
          return dlRetry(function () { return mediaCall(base + "/part?uploadId=" + encodeURIComponent(s.uploadId) + "&part=" + my, { method: "PUT", body: buf }); }, 2).then(function (p) { parts.push(p); off += buf.byteLength; onBytes(buf.byteLength); return next(); });
        });
      }
      return next().catch(function (e) { mediaCall(base + "/abort", { method: "POST", body: JSON.stringify({ uploadId: s.uploadId }) }).catch(function () {}); throw e; });
    });
  }
  function dlCopy(text, btn) {
    var done = function () { var o = btn.textContent; btn.textContent = "Copied"; setTimeout(function () { btn.textContent = o; }, 1500); };
    try { navigator.clipboard.writeText(text).then(done, function () { window.prompt("Copy the link:", text); }); } catch (e) { window.prompt("Copy the link:", text); }
  }
  function expirySelect(cur) {
    var sel = h("select", { "aria-label": "Expiry" });
    DL_DAYS.forEach(function (d) { sel.appendChild(h("option", { value: d[0] == null ? "never" : String(d[0]), text: d[1] })); });
    sel.value = cur == null ? "never" : String(cur);
    return sel;
  }
  function daysOf(sel) { return sel.value === "never" ? null : +sel.value; }

  window.addEventListener("beforeunload", function (e) { if (dlRunning) { e.preventDefault(); e.returnValue = ""; } });
  function renderDeliveries() {
    if (dlRunning) return;
    var box = $("#p-deliveries"); box.innerHTML = "";
    if (!mediaCfg()) { box.appendChild(h("p", { class: "hint", text: "Deliveries use the upload service. Open Cloudflare login (top right), enter the upload address and password, then come back here." })); return; }
    var meter = h("div", { class: "dlmeter" }), formBox = h("div"), list = h("div", { class: "dllist" }), msg = h("p", { class: "msg", role: "status" });
    var newBtn = h("button", { type: "button", class: "btn primary", text: "New delivery" });
    box.appendChild(h("div", { class: "dltop" }, [meter, newBtn])); box.appendChild(msg); box.appendChild(formBox); box.appendChild(list);
    function paint() {
      var i = dlInfo, used = i.used + i.reserved;
      meter.innerHTML = "";
      meter.appendChild(h("div", { class: "dlbar" }, [(function () { var b = h("span"); b.style.width = Math.min(100, Math.round(used / i.cap * 100)) + "%"; return b; })()]));
      meter.appendChild(h("span", { class: "hint", text: "Delivery space: " + mb(used) + " of " + mb(i.cap) + " used. Each gallery up to " + mb(i.galleryMax) + " and " + i.maxFiles + " files." }));
      list.innerHTML = "";
      if (!i.galleries.length) list.appendChild(h("p", { class: "empty", text: "No deliveries yet." }));
      i.galleries.forEach(function (g) {
        var edit = h("button", { type: "button", class: "btn", text: "Settings" }), filesBtn = h("button", { type: "button", class: "btn", text: "Files", disabled: g.ready ? null : "disabled" }), copy = h("button", { type: "button", class: "btn", text: "Copy link" }), del = h("button", { type: "button", class: "btn", text: "Delete" });
        var open = h("a", { class: "btn", href: g.url, target: "_blank", rel: "noopener", text: "Open" });
        copy.onclick = function () { dlCopy(g.url, copy); }; edit.onclick = function () { editDelivery(g); }; filesBtn.onclick = function () { if (!dlRunning) editFiles(g); }; del.onclick = function () { deleteDelivery(g); };
        list.appendChild(h("div", { class: "dlrow" + (g.expired ? " off" : "") }, [
          h("div", { class: "dlinfo" }, [h("strong", { text: g.title }), h("span", { class: "hint", text: (g.ready ? g.files + " files" : "unfinished upload") + " · " + mb(g.bytes) + " · created " + dlDate(g.createdAt) + " · " + dlExpiry(g) + (g.locked ? " · password" : "") }), h("span", { class: "dlurl", text: g.url })]),
          h("div", { class: "dlbtns" }, [copy, open, filesBtn, edit, del])
        ]));
      });
    }
    function refresh() { return mediaCall("/dl/list").then(function (r) { dlInfo = r; paint(); }).catch(function (e) { msg.className = "msg err"; msg.textContent = e.message; }); }
    function editDelivery(g) {
      var title = h("input", { type: "text", value: g.title, maxlength: "120", "aria-label": "Title" }), cur = DL_DAYS.map(function (d) { return d[0]; });
      var sel = h("select", { "aria-label": "Expiry" }); sel.appendChild(h("option", { value: "keep", text: "Keep (" + dlExpiry(g) + ")" }));
      DL_DAYS.forEach(function (d) { sel.appendChild(h("option", { value: d[0] == null ? "never" : String(d[0]), text: "Restart as: " + d[1] })); });
      var pw = h("input", { type: "text", placeholder: g.locked ? "Leave empty to keep the current password" : "Optional password", autocomplete: "off", "aria-label": "Password" });
      var rm = h("input", { type: "checkbox" }), em = h("p", { class: "msg err" });
      var body = h("div", { class: "pk-body mediabody" }, [h("label", {}, ["Title", title]), h("label", {}, ["Expiry", sel]), h("label", {}, ["Password", pw]), g.locked ? h("label", { class: "chk" }, [rm, " Remove the password"]) : null, em]);
      var close = modal("Edit delivery", body, function (c) {
        var save = h("button", { type: "button", class: "btn primary", text: "Save" });
        save.onclick = function () {
          var up = {}; if (title.value.trim() && title.value.trim() !== g.title) up.title = title.value.trim();
          if (sel.value !== "keep") up.days = sel.value === "never" ? null : +sel.value;
          if (pw.value) up.password = pw.value; else if (rm.checked) up.password = "";
          if (!Object.keys(up).length) return c();
          save.disabled = true;
          mediaCall("/dl/" + g.id + "/update", { method: "POST", body: JSON.stringify(up) }).then(function () { c(); refresh(); }).catch(function (e) { save.disabled = false; em.textContent = e.message; });
        };
        return [save, h("button", { type: "button", class: "btn", text: "Cancel", onclick: c })];
      });
    }
    // Add or remove files in a finished gallery. Removing only takes effect when you press Save.
    function editFiles(g) {
      formBox.innerHTML = ""; msg.textContent = "";
      var card = h("div", { class: "dlnew" }, [h("h3", { class: "sec", text: "Files in \"" + g.title + "\"" }), h("p", { class: "hint", text: "Loading…" })]);
      formBox.appendChild(card);
      mediaCall("/dl/" + g.id + "/info").then(function (info) { build(info); }).catch(function (e) { card.lastChild.className = "msg err"; card.lastChild.textContent = e.message; });
      function build(info) {
        var kept = info.files.slice(), removed = {}, added = [], thumbs = {}, thumbQ = [], thumbBusy = false;
        var orig = info.files.slice();
        var fl = h("div", { class: "dlfiles" }), sum = h("p", { class: "hint" }), status = h("p", { class: "msg", role: "status" }), prog = h("div", { class: "dlprog", hidden: "hidden" });
        var pick = h("input", { type: "file", multiple: "multiple", hidden: "hidden" });
        var dz = h("div", { class: "dldrop", tabindex: "0", role: "button", text: "Drop more photos, videos or audio here, or click to choose" });
        var save = h("button", { type: "button", class: "btn primary", text: "Save changes", disabled: "disabled" }), cancel = h("button", { type: "button", class: "btn", text: "Close" });
        card.innerHTML = "";
        [h("h3", { class: "sec", text: "Files in \"" + info.title + "\"" }), h("p", { class: "hint", text: "Remove files with ✕ (you can undo before saving) and add new ones. Changes apply when you press Save; the link stays the same." }), dz, pick, sum, fl, h("div", { class: "dlbtns" }, [save, cancel]), prog, status].forEach(function (x) { card.appendChild(x); });
        function fkey(f) { return f.name + "|" + f.size + "|" + f.lastModified; }
        function totals() {
          var keepN = kept.filter(function (f) { return !removed[f.n]; }), bytes = keepN.reduce(function (a, f) { return a + f.size; }, 0), addB = added.reduce(function (a, f) { return a + f.size; }, 0);
          return { keep: keepN, count: keepN.length + added.length, bytes: bytes + addB, addBytes: addB, removedN: kept.length - keepN.length };
        }
        function recalc() {
          var t = totals(), over = "";
          if (t.bytes > info.galleryMax) over = "Too big: a gallery can hold at most " + mb(info.galleryMax) + ".";
          else if (t.count > info.maxFiles) over = "Too many files: at most " + info.maxFiles + ".";
          else if (t.count < 1) over = "A gallery needs at least one file. Delete the whole delivery instead.";
          else if (t.addBytes + added.length * 1.2e6 > info.free + kept.filter(function (f) { return removed[f.n]; }).reduce(function (a, f) { return a + f.size; }, 0)) over = "Not enough delivery space (" + mb(info.free) + " free).";
          sum.className = "hint" + (over ? " err" : "");
          sum.textContent = over || (t.count + " files, " + mb(t.bytes) + (t.removedN ? " · removing " + t.removedN : "") + (added.length ? " · adding " + added.length : ""));
          save.disabled = !!over || (!t.removedN && !added.length) || dlRunning;
        }
        function paint() {
          if (dlRunning) return;
          fl.innerHTML = "";
          kept.forEach(function (f) {
            var gone = !!removed[f.n], x = h("button", { type: "button", class: "dlx", title: (gone ? "Undo remove " : "Remove ") + f.name, "aria-label": (gone ? "Undo remove " : "Remove ") + f.name, text: gone ? "↺" : "✕" });
            x.onclick = function () { if (gone) delete removed[f.n]; else removed[f.n] = 1; recalc(); paint(); };
            var vis = thumbs["k" + f.n] ? h("img", { src: thumbs["k" + f.n], alt: "" }) : h("span", { class: "dlext", text: /^video\//.test(f.type) ? "VIDEO" : (f.name.split(".").pop() || "file").slice(0, 5).toUpperCase() });
            var tile = h("div", { class: "dlfile" + (gone ? " gone" : "") }, [h("div", { class: "dlthumb" }, [vis, /^video\//.test(f.type) ? h("span", { class: "dlplay", text: "▶" }) : null, x]), h("span", { class: "dlname", title: f.name, text: f.name }), h("span", { class: "hint", text: gone ? "will be removed" : mb(f.size) })]);
            fl.appendChild(tile);
          });
          added.forEach(function (f) {
            var k = fkey(f), type = dlType(f), x = h("button", { type: "button", class: "dlx", title: "Remove " + f.name, "aria-label": "Remove " + f.name, text: "✕" });
            x.onclick = function () { added = added.filter(function (a) { return a !== f; }); if (thumbs[k]) { URL.revokeObjectURL(thumbs[k]); delete thumbs[k]; } recalc(); paint(); };
            var vis = thumbs[k] ? h("img", { src: thumbs[k], alt: "" }) : h("span", { class: "dlext", text: /^video\//.test(type) ? "VIDEO" : (f.name.split(".").pop() || "file").slice(0, 5).toUpperCase() });
            fl.appendChild(h("div", { class: "dlfile new" }, [h("div", { class: "dlthumb" }, [vis, /^video\//.test(type) && thumbs[k] ? h("span", { class: "dlplay", text: "▶" }) : null, x]), h("span", { class: "dlname", title: f.name, text: f.name }), h("span", { class: "hint", text: "new · " + mb(f.size) })]));
          });
        }
        // Existing previews come from the upload service (needs the secret, so they are fetched with it and shown as blobs).
        var existingQ = kept.filter(function (f) { return f.t || f.v; }), c0 = mediaCfg();
        function loadExisting() {
          var f = existingQ.shift(); if (!f) return;
          fetch(c0.url.replace(/\/+$/, "") + "/dl/" + g.id + "/thumb/" + f.n, { headers: { Authorization: "Bearer " + c0.secret } }).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { if (b) thumbs["k" + f.n] = URL.createObjectURL(b); }).catch(function () {}).then(function () { paint(); loadExisting(); });
        }
        function thumbNext() {
          if (thumbBusy) return; var f = thumbQ.shift(); if (!f) return; thumbBusy = true;
          var k = fkey(f), type = dlType(f), fin = function (url) { if (url) thumbs[k] = url; thumbBusy = false; paint(); thumbNext(); };
          if (!added.some(function (x) { return fkey(x) === k; })) return fin(null);
          if (/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) createImageBitmap(f).then(function (bmp) { return scaled(bmp, 260, 0.7); }).then(function (t) { fin(URL.createObjectURL(t.blob)); }, function () { fin(null); });
          else if (/^video\/(mp4|webm|quicktime)$/.test(type)) posterOf(f).then(function (b) { return b ? createImageBitmap(b).then(function (bmp) { return scaled(bmp, 260, 0.7); }).then(function (t) { return URL.createObjectURL(t.blob); }) : null; }).then(fin, function () { fin(null); });
          else fin(null);
        }
        function add(list) {
          var have = {}; added.forEach(function (f) { have[fkey(f)] = 1; });
          Array.prototype.forEach.call(list, function (f) { if (f.size > 0 && !have[fkey(f)]) { added.push(f); have[fkey(f)] = 1; thumbQ.push(f); } });
          added.sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); }); recalc(); paint(); thumbNext();
        }
        dz.onclick = function () { pick.click(); }; dz.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick.click(); } };
        pick.onchange = function () { add(pick.files); pick.value = ""; };
        ["dragover", "dragenter"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add("on"); }); });
        ["dragleave", "drop"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove("on"); }); });
        dz.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files) add(e.dataTransfer.files); });
        function closeAll() { Object.keys(thumbs).forEach(function (k) { URL.revokeObjectURL(thumbs[k]); }); formBox.innerHTML = ""; }
        cancel.onclick = function () { if (!dlRunning) closeAll(); };
        save.onclick = function () {
          if (dlRunning) return;
          var t = totals(), nextN = info.next, sent = 0, doneN = 0, meta = [], failed = null, idx = 0, total = added.reduce(function (a, f) { return a + f.size; }, 0);
          dlRunning = true; save.disabled = cancel.disabled = newBtn.disabled = true; dz.style.pointerEvents = "none"; fl.classList.add("busy");
          Array.prototype.forEach.call(fl.querySelectorAll(".dlx"), function (x) { x.hidden = true; });
          var bar = h("progress", { max: "100", value: "0" }), label = h("span", { class: "hint" });
          function show() { var pc = total ? Math.round(sent / total * 100) : 100; bar.value = pc; label.textContent = added.length ? "Uploading… " + doneN + " of " + added.length + " new files, " + pc + "%" : "Saving…"; }
          if (added.length) { prog.hidden = false; prog.innerHTML = ""; prog.appendChild(bar); prog.appendChild(label); show(); }
          function one(i) {
            var f = added[i], n = nextN + i, type = dlType(f);
            return dlPreviews(f).then(function (pv) {
              var tasks = [];
              if (pv.t) tasks.push(dlRetry(function () { return mediaCall("/dl/" + g.id + "/t/" + n, { method: "PUT", body: pv.t }); }, 2));
              if (pv.v) tasks.push(dlRetry(function () { return mediaCall("/dl/" + g.id + "/v/" + n, { method: "PUT", body: pv.v }); }, 2));
              return Promise.all(tasks).then(function () { return dlUploadOriginal(g.id, n, f, type, function (b) { sent += b; show(); }); }).then(function (crc) {
                meta[i] = { n: n, name: f.name, size: f.size, type: type, crc: crc, w: pv.w || 0, h: pv.h || 0, dur: pv.dur || 0 }; doneN++; show();
              });
            });
          }
          function worker() { if (failed || idx >= added.length) return Promise.resolve(); var i = idx++; return one(i).then(worker, function (e) { failed = failed || e; }); }
          function finish(ok) { dlRunning = false; newBtn.disabled = false; cancel.disabled = false; dz.style.pointerEvents = ""; fl.classList.remove("busy"); if (ok) return; paint(); recalc(); }
          status.className = "msg"; status.textContent = "";
          var pre = added.length ? mediaCall("/dl/" + g.id + "/more", { method: "POST", body: JSON.stringify({ bytes: total, planned: Math.round(total + added.length * 1.2e6), count: added.length }) }).then(function (r) { nextN = Math.max(nextN, r.next || 0); }) : Promise.resolve();
          pre.then(function () { return Promise.all([worker(), worker(), worker()]); }).then(function () {
            if (failed) throw failed;
            var list = t.keep.concat(meta);
            return mediaCall("/dl/" + g.id + "/commit", { method: "POST", body: JSON.stringify({ files: list }) });
          }).then(function () {
            finish(true); closeAll(); msg.className = "msg"; msg.textContent = "Saved: " + t.count + " files in \"" + info.title + "\"."; return refresh();
          }).catch(function (e) {
            status.className = "msg err"; status.textContent = "Nothing was changed: " + (e.message || e);
            // put the gallery back exactly as it was (this also deletes any half-uploaded new files)
            mediaCall("/dl/" + g.id + "/commit", { method: "POST", body: JSON.stringify({ files: orig }) }).catch(function () {});
            finish(false); prog.hidden = true; refresh();
          });
        };
        recalc(); paint(); loadExisting();
      }
    }
    function deleteDelivery(g) {
      var body = h("div", { class: "pk-body" }, [h("p", { text: "Delete \"" + g.title + "\"? Its files are removed right away, the link stops working, and the space is freed. This can't be undone." }), h("p", { class: "msg err" })]);
      modal("Delete delivery", body, function (c) {
        var ok = h("button", { type: "button", class: "btn primary", text: "Delete" });
        ok.onclick = function () { ok.disabled = true; mediaCall("/dl/" + g.id, { method: "DELETE" }).then(function () { c(); msg.className = "msg"; msg.textContent = "Deleted."; refresh(); }).catch(function (e) { ok.disabled = false; body.lastChild.textContent = e.message; }); };
        return [ok, h("button", { type: "button", class: "btn", text: "Cancel", onclick: c })];
      });
    }
    newBtn.onclick = function () { if (!dlRunning) newDelivery(); };

    function newDelivery() {
      formBox.innerHTML = "";
      var files = [], title = h("input", { type: "text", maxlength: "120", placeholder: "Title, e.g. Jan Société Show 14", "aria-label": "Title" });
      var exp = expirySelect(7), pw = h("input", { type: "text", autocomplete: "off", placeholder: "Optional password", "aria-label": "Password" });
      var pick = h("input", { type: "file", multiple: "multiple", hidden: "hidden" }), sum = h("p", { class: "hint" }), go = h("button", { type: "button", class: "btn primary", text: "Create and upload", disabled: "disabled" });
      var cancel = h("button", { type: "button", class: "btn", text: "Cancel" }), prog = h("div", { class: "dlprog", hidden: "hidden" }), status = h("p", { class: "msg", role: "status" });
      var dz = h("div", { class: "dldrop", tabindex: "0", role: "button", text: "Drop photos, videos or audio here, or click to choose" });
      var fields = h("div", { class: "dlfields" }, [h("label", {}, ["Title", title]), h("label", {}, ["Keep it online for", exp]), h("label", {}, ["Password", pw])]);
      var fl = h("div", { class: "dlfiles" }), clearAll = h("button", { type: "button", class: "link", text: "Remove all", hidden: "hidden" });
      var card = h("div", { class: "dlnew" }, [h("h3", { class: "sec", text: "New delivery" }), fields, dz, pick, h("div", { class: "dlsum" }, [sum, clearAll]), fl, h("div", { class: "dlbtns" }, [go, cancel]), prog, status]);
      formBox.appendChild(card);
      function recalc() {
        var total = files.reduce(function (a, f) { return a + f.size; }, 0), i = dlInfo, over = "";
        if (total > i.galleryMax) over = "Too big: a gallery can hold at most " + mb(i.galleryMax) + ".";
        else if (files.length > i.maxFiles) over = "Too many files: at most " + i.maxFiles + ".";
        else if (total + files.length * 1.2e6 > i.free) over = "Not enough delivery space (" + mb(i.free) + " free). Delete an old delivery first.";
        sum.className = "hint" + (over ? " err" : ""); sum.textContent = over || (files.length ? files.length + " files, " + mb(total) : "");
        go.disabled = !files.length || !!over;
      }
      // Small previews of the chosen files, made one at a time so a big batch of large photos does not exhaust memory.
      var thumbs = {}, thumbQ = [], thumbBusy = false;
      function fkey(f) { return f.name + "|" + f.size + "|" + f.lastModified; }
      function thumbNext() {
        if (thumbBusy) return;
        var f = thumbQ.shift(); if (!f) return;
        thumbBusy = true;
        var k = fkey(f), type = dlType(f), done = function (url) { if (url) thumbs[k] = url; thumbBusy = false; paintFiles(); thumbNext(); };
        if (!files.some(function (x) { return fkey(x) === k; })) return done(null);
        if (/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) createImageBitmap(f).then(function (bmp) { return scaled(bmp, 260, 0.7); }).then(function (t) { done(URL.createObjectURL(t.blob)); }, function () { done(null); });
        else if (/^video\/(mp4|webm|quicktime)$/.test(type)) posterOf(f).then(function (b) { return b ? createImageBitmap(b).then(function (bmp) { return scaled(bmp, 260, 0.7); }).then(function (t) { return URL.createObjectURL(t.blob); }) : null; }).then(done, function () { done(null); });
        else done(null);
      }
      function paintFiles() {
        if (dlRunning) return;
        fl.innerHTML = ""; clearAll.hidden = !files.length;
        files.forEach(function (f) {
          var type = dlType(f), k = fkey(f), rm = h("button", { type: "button", class: "dlx", title: "Remove " + f.name, "aria-label": "Remove " + f.name, text: "✕" });
          rm.onclick = function () { files = files.filter(function (x) { return x !== f; }); if (thumbs[k]) { URL.revokeObjectURL(thumbs[k]); delete thumbs[k]; } recalc(); paintFiles(); };
          var vis = thumbs[k] ? h("img", { src: thumbs[k], alt: "" }) : h("span", { class: "dlext", text: /^video\//.test(type) ? "VIDEO" : (f.name.split(".").pop() || "file").slice(0, 5).toUpperCase() });
          fl.appendChild(h("div", { class: "dlfile" }, [h("div", { class: "dlthumb" }, [vis, /^video\//.test(type) && thumbs[k] ? h("span", { class: "dlplay", text: "▶" }) : null, rm]), h("span", { class: "dlname", title: f.name, text: f.name }), h("span", { class: "hint", text: mb(f.size) })]));
        });
      }
      clearAll.onclick = function () { if (dlRunning) return; Object.keys(thumbs).forEach(function (k) { URL.revokeObjectURL(thumbs[k]); }); thumbs = {}; thumbQ = []; files = []; recalc(); paintFiles(); };
      function add(list) {
        var have = {}; files.forEach(function (f) { have[fkey(f)] = 1; });
        Array.prototype.forEach.call(list, function (f) { if (f.size > 0 && !have[fkey(f)]) { files.push(f); have[fkey(f)] = 1; thumbQ.push(f); } });
        files.sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); }); recalc(); paintFiles(); thumbNext();
      }
      dz.onclick = function () { pick.click(); }; dz.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick.click(); } };
      pick.onchange = function () { add(pick.files); pick.value = ""; };
      ["dragover", "dragenter"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add("on"); }); });
      ["dragleave", "drop"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove("on"); }); });
      dz.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files) add(e.dataTransfer.files); });
      cancel.onclick = function () { if (!dlRunning) formBox.innerHTML = ""; };
      go.onclick = function () {
        if (dlRunning || !files.length) return;
        dlRunning = true; go.disabled = cancel.disabled = newBtn.disabled = true; [title, exp, pw, dz].forEach(function (x) { x.disabled = true; }); dz.style.pointerEvents = "none";
        var total = files.reduce(function (a, f) { return a + f.size; }, 0), sent = 0, done = 0, id = null, meta = [], failed = null, nextIdx = 0;
        prog.hidden = false; prog.innerHTML = ""; fl.classList.add("busy"); clearAll.hidden = true; Array.prototype.forEach.call(fl.querySelectorAll(".dlx"), function (x) { x.hidden = true; });
        var bar = h("progress", { max: "100", value: "0" }), label = h("span", { class: "hint" }); prog.appendChild(bar); prog.appendChild(label);
        function show() { var pc = Math.round(sent / total * 100); bar.value = pc; label.textContent = "Uploading… " + done + " of " + files.length + " files, " + pc + "% (" + mb(sent) + " of " + mb(total) + ")"; }
        function one(n) {
          var f = files[n], type = dlType(f);
          return dlPreviews(f).then(function (pv) {
            var tasks = [];
            if (pv.t) tasks.push(dlRetry(function () { return mediaCall("/dl/" + id + "/t/" + n, { method: "PUT", body: pv.t }); }, 2));
            if (pv.v) tasks.push(dlRetry(function () { return mediaCall("/dl/" + id + "/v/" + n, { method: "PUT", body: pv.v }); }, 2));
            return Promise.all(tasks).then(function () { return dlUploadOriginal(id, n, f, type, function (b) { sent += b; show(); }); }).then(function (crc) {
              meta[n] = { n: n, name: f.name, size: f.size, type: type, crc: crc, w: pv.w || 0, h: pv.h || 0, dur: pv.dur || 0 }; done++; show();
            });
          });
        }
        function worker() {
          if (failed || nextIdx >= files.length) return Promise.resolve();
          var n = nextIdx++;
          return one(n).then(worker, function (e) { failed = failed || e; });
        }
        function cleanup() { dlRunning = false; newBtn.disabled = false; }
        var previewEst = files.length * 1.2e6;
        status.className = "msg"; status.textContent = "Preparing…"; show();
        mediaCall("/dl/create", { method: "POST", body: JSON.stringify({ title: title.value, days: daysOf(exp), password: pw.value || undefined, bytes: total, planned: Math.round(total + previewEst), count: files.length }) }).then(function (r) {
          id = r.id; status.textContent = "";
          return Promise.all([worker(), worker(), worker()]);
        }).then(function () {
          if (failed) throw failed;
          return mediaCall("/dl/" + id + "/commit", { method: "POST", body: JSON.stringify({ files: meta, title: title.value.trim() || undefined }) });
        }).then(function (r) {
          cleanup(); formBox.innerHTML = "";
          var copy = h("button", { type: "button", class: "btn primary", text: "Copy link" }); copy.onclick = function () { dlCopy(r.url, copy); };
          formBox.appendChild(h("div", { class: "dlnew" }, [h("h3", { class: "sec", text: "Delivery ready" }), h("p", { class: "dlurl", text: r.url }), h("div", { class: "dlbtns" }, [copy, h("a", { class: "btn", href: r.url, target: "_blank", rel: "noopener", text: "Open" })])]));
          return refresh();
        }).catch(function (e) {
          status.className = "msg err"; status.textContent = "Upload stopped: " + (e.message || e) + (id ? " The unfinished delivery was removed." : "");
          if (id) mediaCall("/dl/" + id, { method: "DELETE" }).catch(function () {});
          cleanup(); go.disabled = false; cancel.disabled = false; [title, exp, pw, dz].forEach(function (x) { x.disabled = false; }); dz.style.pointerEvents = ""; fl.classList.remove("busy"); paintFiles(); refresh();
        });
      };
      recalc();
    }
    refresh();
  }

  /* ---------- Layout ---------- */
  function applyHints() {
    var m = meta(tab), k = m.kind;
    $("#addlabel").textContent = k === "videos" ? "Add videos" : "Add photos";
    $("#file").accept = k === "videos" ? "video/mp4,video/webm" : "image/jpeg,image/png,image/webp";
    var hint = "";
    if (view === "layout" && (k === "photos" || (k === "entries" && editing))) hint = "Place photos side by side in rows, like a printed layout.";
    else if (k === "videos") { var vh = $("#vidhint"); vh.hidden = false; vh.textContent = "Drag to reorder. Desktop has three columns, each plays its own clips in turn (clip 1, 4, 7 in the left column; 2, 5 in the middle; 3, 6 on the right). Phones play them all in one column."; }
    else if (k === "deliveries") hint = "Send photos and videos to a client as a private link. Originals are kept untouched; the client sees a gallery and can download single files or everything as a zip.";
    else if (k === "reels") hint = "Drag to reorder. The first video is the big featured one on the Video page; the rest form the grid.";
    else if (k === "photos") hint = "Captions and alt text. To reorder photos, use the Layout view. Alt text describes the photo for Google and screen readers; blank is filled in automatically.";
    else if (k === "entries" && editing) hint = "Captions and alt text. To reorder photos, use the Layout view; the first photo is the cover.";
    $("#hint").textContent = hint;
    $("#empty").textContent = k === "videos" ? "No videos yet. Add up to " + m.max + " MP4 or WebM clips." : "No photos yet. Drop images here or use Add photos.";
  }
  function layout() {
    try { localStorage.setItem("sajgal-admin-pos", JSON.stringify({ tab: tab, view: view, slug: editing ? editing.slug : "" })); } catch (x) {}
    var m = meta(tab), k = m.kind, grid = k === "photos" || k === "videos" || (k === "entries" && !!editing);
    $("#addbtn").hidden = !grid; $("#drop").hidden = !grid;
    $("#fromshows").hidden = $("#randombtn").hidden = $("#presetbtn").hidden = !(tab === "fashion" && !editing);
    $("#removeall").hidden = !(k === "photos" && !editing);
    $("#p-shows").hidden = k !== "entries"; $("#p-reels").hidden = k !== "reels"; $("#p-menu").hidden = tab !== "landing"; $("#vidhead").hidden = $("#vidhint").hidden = tab !== "landing";
    $("#exporthint").hidden = k !== "videos"; $("#p-seo").hidden = k !== "seo"; $("#p-deliveries").hidden = k !== "deliveries"; $("#save").hidden = k === "deliveries";
    applyHints();
    if (k === "entries") renderShowList();
    if (k === "reels") renderReels();
    if (tab === "landing") renderMenu();
    if (k === "seo") renderSeo();
    if (k === "deliveries") renderDeliveries();
    if (grid) renderGrid();
    renderViewToggle(); renderDraft();
    refreshSave();
  }
  function tabs() {
    var t = $("#tabs"); t.innerHTML = "";
    var sl = $("#seolink"); sl.hidden = false; sl.setAttribute("aria-current", tab === "seo" ? "page" : "false");
    TABS.forEach(function (c) {
      if (c.id === "seo" || c.hide) return;
      t.appendChild(h("button", { type: "button", role: "tab", class: c.id === "videos" || c.id === "deliveries" ? "sep" : false, "aria-selected": String(c.id === tab), text: c.label, onclick: function () {
        if (c.id === tab && !editing) return;
        tab = c.id; editing = null; view = "text"; lay = null; setStatus(""); tabs(); layout();
      } }));
    });
  }
  $("#presetbtn").onclick = openPresets; $("#removeall").onclick = function () { removeAllClick(this); };
  $("#fromshows").onclick = openFromShows; $("#randombtn").onclick = openRandom;
  $("#seolink").onclick = function (e) {
    e.preventDefault(); if (tab === "seo" && !editing) return;
    tab = "seo"; editing = null; view = "text"; lay = null; setStatus(""); tabs(); layout();
  };
  function start() {
    $("#setup").hidden = true; $("#editor").hidden = false; $("#disconnect").hidden = false; $("#cflink").hidden = false;
    setStatus("Loading…");
    ensureDraft().then(function () { return Promise.all(TABS.filter(function (c) { return c.kind !== "deliveries"; }).map(function (c) { return load(c.id); }).concat([loadLayoutFile(), loadPresets(), loadMediaJson()])); }).then(function () {
      setStatus("");
      try {
        var pos = JSON.parse(localStorage.getItem("sajgal-admin-pos") || "null");
        if (pos && pos.tab && meta(pos.tab)) {
          tab = pos.tab === "menu" ? "landing" : pos.tab;
          if (pos.slug && ENT[tab]) editing = (state[tab] || []).filter(function (x) { return x.slug === pos.slug; })[0] || null;
          if ((pos.view === "layout") && (meta(tab).kind === "photos" || editing)) view = "layout";
        }
      } catch (x) {}
      tabs(); layout(); refreshDraft();
    }).catch(function (e) { setStatus(e.message, true); });
  }

  /* ---------- Setup ---------- */
  $("#setup-form").onsubmit = function (e) {
    e.preventDefault();
    var next = { repo: $("#f-repo").value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, ""), branch: $("#f-branch").value.trim(), token: $("#f-token").value.trim() };
    var msg = $("#setup-msg"); msg.className = "msg"; msg.textContent = "Checking…";
    cfg = next;
    api("").then(function (r) {
      if (!r.ok) throw new Error(r.status === 404 || r.status === 401 ? "GitHub could not open that repository with this token. Check the name and the token's permissions." : "GitHub returned " + r.status + ".");
      return r.json();
    }).then(function (j) {
      if (j.permissions && !j.permissions.push) throw new Error("The token can read but not write. Set Contents to Read and write.");
      try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (x) {}
      start();
    }).catch(function (err) { cfg = null; msg.className = "msg err"; msg.textContent = err.message; });
  };
  $("#cflink").onclick = function (e) { e.preventDefault(); openCloudflare(); };
  $("#disconnect").onclick = function (e) {
    e.preventDefault();
    try { localStorage.removeItem(KEY); } catch (x) {}
    location.reload();
  };

  /* ---------- Wiring ---------- */
  $("#file").onchange = function (e) { addFiles(e.target.files); e.target.value = ""; };
  var repInput = h("input", { type: "file", id: "repfile", accept: "video/mp4,video/webm", hidden: "" });
  document.body.appendChild(repInput);
  repInput.onchange = function () {
    var f = repInput.files[0], p = replacing; repInput.value = ""; replacing = null;
    if (!f || !p) return;
    var e = checkVideo(f);
    if (e) { setStatus(e, true); return; }
    setStatus("Preparing video…");
    newVideo(f).then(function (v) {
      p.src = v.src; p.blob = v.blob; p.preview = v.preview; p.poster = v.poster; p.posterBlob = v.posterBlob; p.posterPreview = v.posterPreview;
      markDirty(); renderGrid();
    });
  };
  var phoneInput = h("input", { type: "file", id: "phonefile", accept: "video/mp4,video/webm", hidden: "" });
  document.body.appendChild(phoneInput);
  phoneInput.onchange = function () {
    var f = phoneInput.files[0], p = phoneFor; phoneInput.value = ""; phoneFor = null;
    if (!f || !p) return;
    var e = checkVideo(f); if (e) { setStatus(e, true); return; }
    p.mobile = "/videos/" + slug(f.name) + "-" + stamp() + "-m" + (f.type === "video/webm" ? ".webm" : ".mp4"); p.mobileBlob = f;
    markDirty(); renderGrid();
  };
  $("#save").onclick = save;
  var drop = $("#drop");
  ["dragenter", "dragover"].forEach(function (n) {
    drop.addEventListener(n, function (e) {
      if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, "Files") > -1) { e.preventDefault(); drop.classList.add("over"); }
    });
  });
  ["dragleave", "drop"].forEach(function (n) { drop.addEventListener(n, function () { drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) {
    if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); }
  });
  window.addEventListener("beforeunload", function (e) {
    if (Object.keys(dirty).some(function (k) { return dirty[k]; })) { e.preventDefault(); e.returnValue = ""; }
  });

  setInterval(function () { if (cfg && cfg.token && D.loaded && !publishing && !document.hidden) refreshDraft(); }, 20000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && cfg && cfg.token && D.loaded && !publishing) refreshDraft(); });
  if (cfg && cfg.token) start(); else $("#setup").hidden = false;
})();
