import { useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Camera, DoorOpen,
  Heart, Home, ImagePlus, Keyboard, Plus, Sparkles, X, CalendarDays,
  Gamepad2, CheckCircle2,
} from "lucide-react";
import GameCanvas from "./game/GameCanvas";
import type { MemoryEntry, MemoryObject } from "./game/types";

const STORAGE_KEY = "pixel-memories-v1";

function loadMemories(): MemoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as MemoryEntry[] : [];
  } catch {
    return [];
  }
}

async function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Foto tidak bisa dibaca."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Format foto tidak didukung."));
      image.onload = () => {
        const max = 760;
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) return reject(new Error("Browser tidak mendukung pemrosesan foto."));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.76));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function formatDate(date: string) {
  if (!date) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric", month: "short", year: "numeric",
  }).format(new Date(`${date}T00:00:00`));
}

function App() {
  const [memories, setMemories] = useState<MemoryEntry[]>(loadMemories);
  const [nearby, setNearby] = useState<MemoryObject | null>(null);
  const [isSleeping, setIsSleeping] = useState(false);
  const [isSitting, setIsSitting] = useState(false);
  const [activeObject, setActiveObject] = useState<MemoryObject | null>(null);
  const [modal, setModal] = useState<"object" | "journal" | "editor" | null>(null);
  const [editorObject, setEditorObject] = useState<MemoryObject | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(memories));
    } catch {
      setNotice("Penyimpanan browser hampir penuh. Coba kurangi ukuran foto.");
    }
  }, [memories]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const objectMemories = useMemo(
    () => activeObject ? memories.filter((memory) => memory.objectId === activeObject.id) : [],
    [memories, activeObject],
  );

  function handleInteract(object: MemoryObject) {
    setActiveObject(object);
    setModal("object");
  }

  function openEditor(object: MemoryObject | null = null) {
    setEditorObject(object);
    setModal("editor");
  }

  function saveMemory(entry: Omit<MemoryEntry, "id">) {
    const next: MemoryEntry = { ...entry, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` };
    setMemories((current) => [next, ...current]);
    setModal(null);
    setNotice("Kenangan berhasil disimpan di rumahmu.");
  }

  function deleteMemory(id: string) {
    setMemories((current) => current.filter((memory) => memory.id !== id));
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="Pixel Memories home">
          <span className="brand-mark"><Home size={19} /></span>
          <span className="brand-copy">
            <strong>PIXEL MEMORIES</strong>
            <small>a little home for your life stories</small>
          </span>
        </a>
        <div className="top-actions">
          <div className="save-status"><span className="status-dot" /> Saved locally</div>
          <button className="button button-soft" onClick={() => setModal("journal")}>
            <BookOpen size={16} /> Journal <span className="count-pill">{memories.length}</span>
          </button>
          <button className="button button-primary" onClick={() => openEditor()}>
            <Plus size={16} /> New memory
          </button>
        </div>
      </header>

      <section className="welcome-row" id="home">
        <div>
          <div className="eyebrow"><Sparkles size={13} /> YOUR LITTLE WORLD</div>
          <h1>Welcome home<span>.</span></h1>
          <p>Walk around, explore your rooms, and keep the moments that matter.</p>
        </div>
      </section>

      <main className="workspace">
        <section className="game-panel">
          <div className="game-panel-head">
            <div className="panel-title">
              <span className="live-dot" />
              <div><strong>My Home</strong><small>Isometric house · cutaway view</small></div>
            </div>
            <div className="room-badge"><Home size={13} /> HOME · DAY 01</div>
          </div>

          <div className="game-stage">
            <GameCanvas
              onInteract={handleInteract}
              onNearby={setNearby}
              onSleepChange={setIsSleeping}
              onSitChange={setIsSitting}
            />
            {(isSleeping || isSitting || nearby) && (
              <div className="interaction-hint">
                <kbd>E</kbd>
                {isSleeping ? (
                  <span>Bangun dari <strong>Tempat tidur</strong></span>
                ) : isSitting ? (
                  <span>Berdiri dari <strong>Sofa</strong></span>
                ) : nearby?.id === "bed" ? (
                  <span>Tidur di <strong>{nearby.label}</strong></span>
                ) : nearby?.id === "sofa" ? (
                  <span>Duduk di <strong>{nearby.label}</strong></span>
                ) : (
                  <span>Interact with <strong>{nearby?.label}</strong></span>
                )}
              </div>
            )}
            <div className="stage-caption"><span className="caption-dot" /> A quiet place for all your memories</div>
          </div>

          <div className="game-controls">
            <div className="control-group">
              <span className="control-label"><Keyboard size={14} /> MOVE</span>
              <div className="key-cluster" aria-label="Movement keys">
                <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>
              </div>
              <span className="control-muted">or arrow keys</span>
            </div>
            <div className="control-divider" />
            <div className="control-group">
              <span className="control-label"><DoorOpen size={14} /> INTERACT</span>
              <kbd className="key-wide">E</kbd>
              <span className="control-muted">near an object</span>
            </div>
            <div className="control-spacer" />
            <div className="control-note"><Sparkles size={14} /> Explore every corner</div>
          </div>
        </section>
      </main>

      <footer className="footer-note">
        <span>PIXEL MEMORIES</span>
        <span>Made of little moments <Heart size={12} fill="currentColor" /></span>
      </footer>

      {notice && <div className="toast"><CheckCircle2 size={17} /> {notice}</div>}

      {modal === "object" && activeObject && (
        <Modal onClose={() => setModal(null)}>
          <div className="modal-heading">
            <span className="modal-icon"><Sparkles size={19} /></span>
            <div><span className="eyebrow">{activeObject.category.toUpperCase()}</span><h2>{activeObject.label}</h2></div>
          </div>
          <p className="modal-description">{activeObject.description}</p>
          <div className="modal-section-head"><strong>Memories kept here</strong><span>{objectMemories.length} saved</span></div>
          {objectMemories.length === 0 ? (
            <div className="modal-empty"><Camera size={22} /><strong>No memories here yet</strong><span>This little corner is waiting for a story.</span></div>
          ) : (
            <div className="modal-memory-list">
              {objectMemories.map((memory) => <MemoryRow key={memory.id} memory={memory} onDelete={deleteMemory} />)}
            </div>
          )}
          <button className="button button-primary button-full" onClick={() => openEditor(activeObject)}><Plus size={16} /> Add a memory here</button>
        </Modal>
      )}

      {modal === "journal" && (
        <Modal onClose={() => setModal(null)} wide>
          <div className="modal-heading">
            <span className="modal-icon"><BookOpen size={19} /></span>
            <div><span className="eyebrow">YOUR PERSONAL ARCHIVE</span><h2>Memory journal</h2></div>
          </div>
          <p className="modal-description">A collection of moments, milestones, and little things you want to remember.</p>
          {memories.length === 0 ? (
            <div className="modal-empty journal-empty"><BookOpen size={25} /><strong>Your journal is still empty</strong><span>Start by saving a moment from your life.</span><button className="button button-primary" onClick={() => openEditor()}><Plus size={15} /> Write first memory</button></div>
          ) : (
            <div className="journal-grid">
              {[...memories].sort((a, b) => b.date.localeCompare(a.date)).map((memory) => (
                <article className="journal-card" key={memory.id}>
                  {memory.photo && <img className="journal-photo" src={memory.photo} alt="" />}
                  <div className="journal-card-body">
                    <div className="journal-meta"><span>{memory.category}</span><time>{formatDate(memory.date)}</time></div>
                    <h3>{memory.title}</h3>
                    <p>{memory.body}</p>
                    {memory.objectLabel && <small className="kept-at">Kept at · {memory.objectLabel}</small>}
                    <button className="delete-link" onClick={() => deleteMemory(memory.id)}>Delete memory</button>
                  </div>
                </article>
              ))}
            </div>
          )}
          <button className="button button-primary button-full journal-add" onClick={() => openEditor()}><Plus size={16} /> Add new memory</button>
        </Modal>
      )}

      {modal === "editor" && (
        <MemoryEditor
          object={editorObject}
          onClose={() => setModal(editorObject ? "object" : null)}
          onSave={saveMemory}
        />
      )}
    </div>
  );
}

function Modal({ children, onClose, wide = false }: { children: ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`modal-card ${wide ? "modal-wide" : ""}`}>
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        {children}
      </section>
    </div>
  );
}

function MemoryRow({ memory, onDelete }: { memory: MemoryEntry; onDelete: (id: string) => void }) {
  return (
    <div className="memory-row">
      {memory.photo ? <img src={memory.photo} alt="" /> : <span className="memory-row-icon"><Camera size={16} /></span>}
      <div className="memory-row-copy"><strong>{memory.title}</strong><small>{formatDate(memory.date)} · {memory.category}</small><p>{memory.body}</p></div>
      <button className="delete-icon" onClick={() => onDelete(memory.id)} title="Delete memory"><X size={15} /></button>
    </div>
  );
}

function MemoryEditor({
  object, onClose, onSave,
}: {
  object: MemoryObject | null;
  onClose: () => void;
  onSave: (entry: Omit<MemoryEntry, "id">) => void;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState(object?.category ?? "Momen");
  const [body, setBody] = useState("");
  const [photo, setPhoto] = useState<string | undefined>();
  const [photoName, setPhotoName] = useState("");
  const [error, setError] = useState("");

  async function handlePhoto(file?: File) {
    if (!file) return;
    try {
      const data = await compressImage(file);
      setPhoto(data);
      setPhotoName(file.name);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Foto gagal diproses.");
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || !body.trim()) {
      setError("Isi judul dan cerita singkatnya dulu.");
      return;
    }
    onSave({
      objectId: object?.id,
      objectLabel: object?.label,
      title: title.trim(),
      date,
      category,
      body: body.trim(),
      photo,
    });
  }

  return (
    <Modal onClose={onClose}>
      <div className="modal-heading">
        <span className="modal-icon"><ImagePlus size={19} /></span>
        <div><span className="eyebrow">{object ? `SAVE TO ${object.label.toUpperCase()}` : "A MOMENT TO KEEP"}</span><h2>New memory</h2></div>
      </div>
      <form className="memory-form" onSubmit={submit}>
        <label>Memory title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A day worth remembering..." maxLength={70} autoFocus /></label>
        <div className="form-two">
          <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label>Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {[ "Momen", "Keluarga", "Pencapaian", "Pendidikan", "Perjalanan", "Persahabatan", "Jurnal pribadi", "Refleksi diri", "Hiburan", "Lainnya" ].map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        </div>
        <label>Your story<textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a little about what happened, who was there, or how it felt..." rows={4} maxLength={1200} /></label>
        <label className="upload-label">
          <span className="upload-icon"><ImagePlus size={17} /></span>
          <span><strong>{photoName || "Add a photo (optional)"}</strong><small>Image is resized before being saved in this browser.</small></span>
          <input type="file" accept="image/*" onChange={(e) => handlePhoto(e.target.files?.[0])} />
        </label>
        {photo && <div className="photo-preview"><img src={photo} alt="Memory preview" /><button type="button" onClick={() => { setPhoto(undefined); setPhotoName(""); }}>Remove photo</button></div>}
        {error && <p className="form-error">{error}</p>}
        <button className="button button-primary button-full" type="submit"><CheckCircle2 size={16} /> Save memory</button>
      </form>
    </Modal>
  );
}

export default App;