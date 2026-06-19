(() => {
  "use strict";
 
  const DB_NAME = "reading-room-db";
  const STORE = "books";
  let db = null;
 
  const spineColors = ["var(--accent)", "var(--accent-2)", "var(--accent-3)", "#f4b860"];
 
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const uploadQueue = document.getElementById("uploadQueue");
  const shelfGrid = document.getElementById("shelfGrid");
  const emptyState = document.getElementById("emptyState");
  const bookCount = document.getElementById("bookCount");
  const searchBox = document.getElementById("searchBox");
  const sortBtn = document.getElementById("sortBtn");
  const toast = document.getElementById("toast");
  const statCount = document.getElementById("statCount");
  const statSize = document.getElementById("statSize");
 
  let allBooks = [];
  let sortMode = "recent"; // "recent" | "az"
 
  // ---------- IndexedDB helpers ----------
  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) {
          const store = d.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("addedAt", "addedAt");
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
 
  function tx(mode) {
    return db.transaction(STORE, mode).objectStore(STORE);
  }
 
  function addBook(book) {
    return new Promise((resolve, reject) => {
      const req = tx("readwrite").add(book);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }
 
  function deleteBook(id) {
    return new Promise((resolve, reject) => {
      const req = tx("readwrite").delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }
 
  function getAllBooks() {
    return new Promise((resolve, reject) => {
      const req = tx("readonly").getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
 
  // ---------- Utilities ----------
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove("show"), 2400);
  }
 
  function formatBytes(bytes) {
    if (bytes === 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  }
 
  function formatDate(ts) {
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
 
  function extOf(name) {
    const parts = name.split(".");
    return parts.length > 1 ? parts.pop().toUpperCase() : "FILE";
  }
 
  function titleFromName(name) {
    const dot = name.lastIndexOf(".");
    const base = dot > 0 ? name.slice(0, dot) : name;
    return base.replace(/[_-]+/g, " ");
  }
 
  function colorForId(id) {
    let sum = 0;
    for (let i = 0; i < id.length; i++) sum += id.charCodeAt(i);
    return spineColors[sum % spineColors.length];
  }
 
  function uid() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
 
  // ---------- Rendering ----------
  function render() {
    const query = searchBox.value.trim().toLowerCase();
    let list = allBooks.filter(b => b.name.toLowerCase().includes(query));
 
    if (sortMode === "recent") {
      list = list.slice().sort((a, b) => b.addedAt - a.addedAt);
    } else {
      list = list.slice().sort((a, b) => a.name.localeCompare(b.name));
    }
 
    bookCount.textContent = allBooks.length;
    statCount.textContent = allBooks.length;
    statSize.textContent = formatBytes(allBooks.reduce((sum, b) => sum + b.size, 0));
    shelfGrid.innerHTML = "";
 
    if (allBooks.length === 0) {
      emptyState.classList.remove("hidden");
      shelfGrid.classList.add("hidden");
      return;
    }
 
    emptyState.classList.add("hidden");
    shelfGrid.classList.remove("hidden");
 
    if (list.length === 0) {
      const msg = document.createElement("p");
      msg.style.color = "var(--ink-soft)";
      msg.style.gridColumn = "1 / -1";
      msg.textContent = `No books match "${query}".`;
      shelfGrid.appendChild(msg);
      return;
    }
 
    list.forEach((book, idx) => {
      const card = document.createElement("article");
      card.className = "book-card";
      card.style.animationDelay = `${Math.min(idx * 0.04, 0.4)}s`;
 
      const spine = document.createElement("div");
      spine.className = "book-spine";
      spine.style.background = colorForId(book.id);
      spine.textContent = extOf(book.name);
 
      const title = document.createElement("h3");
      title.className = "book-title";
      title.textContent = titleFromName(book.name);
      title.style.margin = "0";
      title.style.fontFamily = "var(--font-display)";
 
      const meta = document.createElement("div");
      meta.className = "book-meta";
      meta.innerHTML = `<span>${formatBytes(book.size)}</span><span>${formatDate(book.addedAt)}</span>`;
 
      const actions = document.createElement("div");
      actions.className = "book-actions";
 
      const dlBtn = document.createElement("button");
      dlBtn.className = "icon-btn download";
      dlBtn.textContent = "Download";
      dlBtn.addEventListener("click", () => downloadBook(book));
 
      const delBtn = document.createElement("button");
      delBtn.className = "icon-btn delete";
      delBtn.textContent = "Remove";
      delBtn.addEventListener("click", () => removeBook(book, card));
 
      actions.append(dlBtn, delBtn);
      card.append(spine, title, meta, actions);
      shelfGrid.appendChild(card);
    });
  }
 
  function downloadBook(book) {
    const url = URL.createObjectURL(book.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = book.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloading "${book.name}"`);
  }
 
  async function removeBook(book, cardEl) {
    cardEl.style.transition = "opacity 0.25s ease, transform 0.25s ease";
    cardEl.style.opacity = "0";
    cardEl.style.transform = "scale(0.92)";
    setTimeout(async () => {
      await deleteBook(book.id);
      allBooks = allBooks.filter(b => b.id !== book.id);
      render();
      showToast(`Removed "${book.name}" from your vault`);
    }, 220);
  }
 
  // ---------- Upload ----------
  function handleFiles(files) {
    [...files].forEach(uploadOneFile);
  }
 
  function uploadOneFile(file) {
    const rowId = uid();
    const row = document.createElement("div");
    row.className = "upload-row";
    row.innerHTML = `
      <span class="name">${file.name}</span>
      <div class="upload-bar"><div class="upload-bar-fill" id="fill-${rowId}"></div></div>
    `;
    uploadQueue.appendChild(row);
    const fill = row.querySelector(`#fill-${rowId}`);
 
    // Read with progress via FileReader for a real progress signal
    const reader = new FileReader();
    reader.onprogress = (e) => {
      if (e.lengthComputable) {
        fill.style.width = `${Math.round((e.loaded / e.total) * 100)}%`;
      }
    };
    reader.onload = async () => {
      fill.style.width = "100%";
      const book = {
        id: uid(),
        name: file.name,
        size: file.size,
        type: file.type || "application/octet-stream",
        addedAt: Date.now(),
        blob: file
      };
      try {
        await addBook(book);
        allBooks.push(book);
        render();
        showToast(`"${file.name}" added to your vault`);
      } catch (err) {
        showToast(`Couldn't store "${file.name}" — file may be too large`);
      }
      setTimeout(() => {
        row.style.transition = "opacity 0.3s ease";
        row.style.opacity = "0";
        setTimeout(() => row.remove(), 300);
      }, 500);
    };
    reader.onerror = () => {
      showToast(`Something went wrong reading "${file.name}"`);
      row.remove();
    };
    reader.readAsArrayBuffer(file);
  }
 
  // ---------- Events ----------
  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });
 
  fileInput.addEventListener("change", (e) => {
    handleFiles(e.target.files);
    fileInput.value = "";
  });
 
  ["dragenter", "dragover"].forEach(evt =>
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    })
  );
 
  ["dragleave", "drop"].forEach(evt =>
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
    })
  );
 
  dropzone.addEventListener("drop", (e) => {
    if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
  });
 
  searchBox.addEventListener("input", render);
 
  sortBtn.addEventListener("click", () => {
    sortMode = sortMode === "recent" ? "az" : "recent";
    sortBtn.textContent = sortMode === "recent" ? "Recently added" : "Title A–Z";
    render();
  });
 
  // ---------- Init ----------
  (async function init() {
    try {
      db = await openDB();
      allBooks = await getAllBooks();
    } catch (err) {
      showToast("Your browser blocked local storage — uploads won't persist.");
      allBooks = [];
    }
    render();
  })();
})();
 