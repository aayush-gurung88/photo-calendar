import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  addMonths,
  format,
  getDay,
  getDaysInMonth,
  isAfter,
  isSameDay,
  startOfDay,
  startOfMonth,
} from "date-fns";
import { PhotoImage } from "./components/PhotoImage";
import { prepareImage, UndecodableImageError } from "./lib/image";
import { migrateLegacyPhotos } from "./lib/migration";
import {
  readPhotos,
  readPlans,
  readPhotoNotes,
  savePhotoNote,
  updatePhoto,
  updatePlan,
} from "./lib/storage";
import type { Photo, Photos, Plans } from "./lib/storage";

const MAX_PHOTOS = 1;
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const dateKey = (date: Date) => format(date, "yyyy-MM-dd");
const photoIds = new WeakMap<Blob, number>();
let nextPhotoId = 0;
function photoKey(photo: Photo): string {
  if (typeof photo === "string") return "legacy:" + photo;
  if (!photoIds.has(photo)) photoIds.set(photo, ++nextPhotoId);
  return "blob:" + photoIds.get(photo);
}

function App() {
  const reduceMotion = useReducedMotion();
  const motionDuration = reduceMotion ? 0 : 0.18;
  const [today, setToday] = useState(() => new Date());
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(() => new Date());
  const [photos, setPhotos] = useState<Photos>({});
  const [plans, setPlans] = useState<Plans>({});
  const [photoNotes, setPhotoNotes] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingNote, setSavingNote] = useState(false);
  const [noteMessage, setNoteMessage] = useState({
    key: "",
    text: "",
    error: false,
  });
  const [planDrafts, setPlanDrafts] = useState<Plans>({});
  const [savingPlan, setSavingPlan] = useState(false);
  const [planMessage, setPlanMessage] = useState({
    key: "",
    text: "",
    error: false,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const [shown, setShown] = useState({ key: "", index: 0 });
  const [notice, setNotice] = useState({ key: "", text: "" });
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedKey = dateKey(selected);
  const dayPhotos = photos[selectedKey] ?? [];
  const plan = plans[selectedKey] ?? "";
  const planDraft = planDrafts[selectedKey] ?? plan;
  const note = photoNotes[selectedKey] ?? "";
  const noteDraft = noteDrafts[selectedKey] ?? note;
  const isFuture = isAfter(startOfDay(selected), startOfDay(today));
  const canAdd =
    !isFuture &&
    !loading &&
    storageReady &&
    !busy &&
    dayPhotos.length < MAX_PHOTOS;
  const shownIndex =
    shown.key === selectedKey && shown.index < dayPhotos.length
      ? shown.index
      : 0;
  const offset = (getDay(month) + 6) % 7;
  const count = getDaysInMonth(month);
  const monthPhotoCount = Object.keys(photos).filter((key) =>
    key.startsWith(format(month, "yyyy-MM")),
  ).length;

  useEffect(() => {
    const refreshToday = () => setToday(new Date());
    const timer = window.setInterval(refreshToday, 60_000);
    window.addEventListener("focus", refreshToday);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshToday);
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const saved = await readPhotos();
        const failed = await migrateLegacyPhotos(saved, () => active);
        if (!active) return;
        const [migrated, savedPlans, savedNotes] = await Promise.all([
          readPhotos(),
          readPlans(),
          readPhotoNotes(),
        ]);
        if (active) {
          setPhotos(migrated);
          setPlans(savedPlans);
          setPhotoNotes(savedNotes);
          setStorageReady(true);
          if (failed)
            setError(
              "Some saved photos could not be compressed. Your originals are still saved; the app will try again next time.",
            );
        }
      } catch {
        if (active)
          setError(
            "Your saved photos could not be loaded. Check that browser storage is available.",
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const changeMonth = (amount: number) => {
    const next = addMonths(month, amount);
    setMonth(next);
    setSelected(next);
    setShown({ key: dateKey(next), index: 0 });
    setError("");
  };

  async function savePlan() {
    const key = selectedKey;
    const value = planDraft;
    setSavingPlan(true);
    setPlanMessage({ key, text: "", error: false });
    try {
      await updatePlan(key, value);
      setPlans((current) => {
        const next = { ...current };
        if (value.trim()) next[key] = value;
        else delete next[key];
        return next;
      });
      setPlanMessage({
        key,
        text: value.trim() ? "Plan saved." : "Plan cleared.",
        error: false,
      });
    } catch {
      setPlanMessage({
        key,
        text: "Could not save your plan. Please try again.",
        error: true,
      });
    } finally {
      setSavingPlan(false);
    }
  }

  async function handleSavePhotoNote() {
    const date = selectedKey;
    const value = noteDraft.trim() ? noteDraft : "";

    setSavingNote(true);
    setNoteMessage({ key: date, text: "", error: false });

    try {
      await savePhotoNote(date, value);

      setPhotoNotes((current) => {
        const updated = { ...current };

        if (value) {
          updated[date] = value;
        } else {
          delete updated[date];
        }

        return updated;
      });

      setNoteDrafts((current) => ({ ...current, [date]: value }));
      setNoteMessage({
        key: date,
        text: value ? "Note saved." : "Note cleared.",
        error: false,
      });
    } catch {
      setNoteMessage({
        key: date,
        text: "Could not save your note. Please try again.",
        error: true,
      });
    } finally {
      setSavingNote(false);
    }
  }

  async function saveFiles(files: File[]) {
    if (!files.length) return;
    if (isAfter(startOfDay(selected), startOfDay(new Date()))) {
      setError("You can add photos when this day arrives.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    const available = MAX_PHOTOS - dayPhotos.length;
    setBusy(true);
    setError("");
    setNotice({ key: selectedKey, text: "" });
    try {
      const images: Blob[] = [];
      let unreadable = 0;
      let overLimit = 0;
      for (const file of files) {
        if (images.length >= available) {
          overLimit++;
          continue;
        }
        try {
          images.push(await prepareImage(file));
        } catch (error) {
          if (error instanceof UndecodableImageError) unreadable++;
          else throw error;
        }
      }
      if (images.length) {
        if (isAfter(startOfDay(selected), startOfDay(new Date()))) {
          setError("You can add photos when this day arrives.");
          return;
        }
        const updated = [...dayPhotos, ...images];
        await updatePhoto(selectedKey, updated);
        setPhotos((current) => ({ ...current, [selectedKey]: updated }));
      }
      const messages = [];
      if (unreadable)
        messages.push(
          unreadable +
            (unreadable === 1 ? " photo could" : " photos could") +
            " not be opened. Try another image format.",
        );
      if (overLimit)
        messages.push(
          overLimit +
            (overLimit === 1 ? " photo was" : " photos were") +
            " not added; the limit is 1 photo per day.",
        );
      if (messages.length)
        setNotice({ key: selectedKey, text: messages.join(" ") });
    } catch {
      setError(
        "The photos could not be prepared or saved. Please try again and check browser storage.",
      );
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function removePhoto(photoIndex: number) {
    if (!window.confirm("Remove this photo?")) return;
    setBusy(true);
    setError("");
    setNotice({ key: selectedKey, text: "" });
    try {
      const updated = dayPhotos.filter((_, index) => index !== photoIndex);
      await updatePhoto(selectedKey, updated.length ? updated : undefined);
      setPhotos((current) => {
        const next = { ...current };
        if (updated.length) next[selectedKey] = updated;
        else delete next[selectedKey];
        return next;
      });
      setShown({
        key: selectedKey,
        index:
          photoIndex === shownIndex
            ? 0
            : shownIndex - (photoIndex < shownIndex ? 1 : 0),
      });
    } catch {
      setError("The photo could not be removed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ✳
          </span>
          <span>
            dayframe<small>YOUR PHOTO CALENDAR</small>
          </span>
        </div>
        <span className="top-note">A little moment, every day.</span>
      </header>

      <main className="workspace">
        <div className="intro">
          <div>
            <span className="eyebrow">YOUR DAYS, IN PICTURES</span>
            <h1>Make room for memories.</h1>
            <p>A photo a day makes the little moments last.</p>
          </div>
          <span className="intro-spark" aria-hidden="true">
            ✳
          </span>
        </div>
        <div className="layout">
          <section className="calendar-card" aria-label="Photo calendar">
            <div className="calendar-binding" aria-hidden="true">
              {Array.from({ length: 10 }, (_, index) => (
                <span key={index} />
              ))}
            </div>
            <div className="calendar-heading">
              <div>
                <span className="eyebrow">THE CALENDAR</span>
                <h2>
                  {format(month, "MMMM")} <span>{format(month, "yyyy")}</span>
                </h2>
              </div>
              <div className="navigation">
                <button
                  aria-label="Previous month"
                  onClick={() => changeMonth(-1)}
                >
                  ←
                </button>
                <button aria-label="Next month" onClick={() => changeMonth(1)}>
                  →
                </button>
              </div>
            </div>
            <motion.div
              key={format(month, "yyyy-MM")}
              initial={reduceMotion ? false : { opacity: 0.55, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: motionDuration }}
            >
              <div className="weekdays">
                {weekdays.map((day) => (
                  <div key={day}>{day}</div>
                ))}
              </div>
              <div className="calendar-grid">
                {Array.from({ length: offset }, (_, index) => (
                  <div className="empty-day" key={`empty-${index}`} />
                ))}
                {Array.from({ length: count }, (_, index) => {
                  const date = new Date(
                    month.getFullYear(),
                    month.getMonth(),
                    index + 1,
                  );
                  const images = photos[dateKey(date)] ?? [];
                  const hasPlan = Boolean(plans[dateKey(date)]);
                  const image = images[0];
                  return (
                    <button
                      key={index}
                      className={`day ${isSameDay(date, selected) ? "selected" : ""} ${image ? "has-photo" : ""}`}
                      onClick={() => {
                        setSelected(date);
                        setShown({ key: dateKey(date), index: 0 });
                        setError("");
                      }}
                      aria-label={`${format(date, "MMMM d, yyyy")}${image ? ", " + images.length + (images.length === 1 ? " photo" : " photos") : ""}${hasPlan ? ", has a plan" : ""}`}
                      aria-pressed={isSameDay(date, selected)}
                    >
                      {image && <PhotoImage photo={image} alt="" />}
                      <span className="day-number">{index + 1}</span>
                      {images.length > 1 && (
                        <span className="photo-count">
                          +{images.length - 1}
                        </span>
                      )}
                      {hasPlan && (
                        <span className="plan-dot" aria-hidden="true" />
                      )}
                      {isSameDay(date, today) && (
                        <span className="today-dot" aria-label="Today" />
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.div>
            <div className="calendar-footer">
              <span>
                <i /> TODAY
              </span>
              <span>
                {monthPhotoCount}{" "}
                {monthPhotoCount === 1 ? "MEMORY" : "MEMORIES"} THIS MONTH
              </span>
            </div>
          </section>

          <aside className="detail-card" aria-label="Selected day">
            <span className="eyebrow">A MOMENT IN TIME</span>
            <h2>{format(selected, "EEEE")}</h2>
            <p className="detail-date">{format(selected, "MMMM d, yyyy")}</p>
            {(isFuture || plan || planDraft) && (
              <section className="plan-card" aria-label="Plan for selected day">
                <div className="plan-card-heading">
                  <span className="plan-icon" aria-hidden="true">
                    ✳
                  </span>
                  <div>
                    <span className="plan-overline">
                      A LITTLE SOMETHING TO LOOK FORWARD TO
                    </span>
                    <h3>Make a plan.</h3>
                  </div>
                </div>
                <p className="plan-intro">
                  A little note for this day, whenever you're ready.
                </p>
                <label className="plan-label" htmlFor="plan-note">
                  YOUR PLAN
                </label>
                <textarea
                  id="plan-note"
                  value={planDraft}
                  disabled={!storageReady || savingPlan}
                  maxLength={500}
                  placeholder="What are you looking forward to?"
                  onChange={(event) => {
                    const value = event.target.value;
                    setPlanDrafts((current) => ({
                      ...current,
                      [selectedKey]: value,
                    }));
                    setPlanMessage({
                      key: selectedKey,
                      text: "",
                      error: false,
                    });
                  }}
                />
                <div className="plan-actions">
                  <span>{planDraft.length}/500</span>
                  <button
                    className="plan-save"
                    disabled={!storageReady || savingPlan || planDraft === plan}
                    onClick={() => void savePlan()}
                  >
                    {savingPlan ? "Saving…" : "Save plan"}
                  </button>
                </div>
                {planMessage.key === selectedKey && planMessage.text && (
                  <p
                    className={
                      planMessage.error
                        ? "plan-status plan-error"
                        : "plan-status"
                    }
                    role={planMessage.error ? "alert" : "status"}
                  >
                    {planMessage.text}
                  </p>
                )}
              </section>
            )}
            {(!isFuture || dayPhotos.length > 0) && (
              <>
                <div
                  className={
                    "photo-frame " + (dayPhotos.length ? "filled" : "")
                  }
                >
                  <AnimatePresence initial={false}>
                    <motion.div
                      className="photo-display"
                      key={
                        dayPhotos.length
                          ? photoKey(dayPhotos[shownIndex])
                          : "empty"
                      }
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: motionDuration }}
                    >
                      {dayPhotos.length ? (
                        <PhotoImage
                          photo={dayPhotos[shownIndex]}
                          alt={
                            "Memory " +
                            (shownIndex + 1) +
                            " for " +
                            format(selected, "MMMM d, yyyy")
                          }
                        />
                      ) : (
                        <div className="placeholder">
                          <span className="placeholder-icon" aria-hidden="true">
                            ✳
                          </span>
                          <strong>Your day, your story.</strong>
                          <p>
                            Add a photo to remember
                            <br />
                            this moment.
                          </p>
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>

                {dayPhotos.length > 0 && (
                  <section className="plan-card" aria-label="Photo note">
                    <label className="plan-label" htmlFor="photo-note">
                      A NOTE FOR THIS DAY
                    </label>

                    <textarea
                      id="photo-note"
                      value={noteDraft}
                      maxLength={500}
                      disabled={!storageReady || savingNote}
                      placeholder="What would you like to remember?"
                      onChange={(event) => {
                        const value = event.target.value;
                        setNoteDrafts((current) => ({
                          ...current,
                          [selectedKey]: value,
                        }));
                        setNoteMessage({
                          key: selectedKey,
                          text: "",
                          error: false,
                        });
                      }}
                    />

                    <div className="plan-actions">
                      <span>{noteDraft.length}/500</span>
                      <button
                        className="plan-save"
                        disabled={
                          !storageReady || savingNote || noteDraft === note
                        }
                        onClick={() => void handleSavePhotoNote()}
                      >
                        {savingNote ? "Saving…" : "Save note"}
                      </button>
                    </div>

                    {noteMessage.key === selectedKey && noteMessage.text && (
                      <p
                        className={
                          noteMessage.error
                            ? "plan-status plan-error"
                            : "plan-status"
                        }
                        role={noteMessage.error ? "alert" : "status"}
                      >
                        {noteMessage.text}
                      </p>
                    )}
                  </section>
                )}
                <div
                  className="photo-slots"
                  role="group"
                  aria-label="Photos for selected day"
                >
                  <AnimatePresence initial={false} mode="popLayout">
                    {Array.from(
                      { length: Math.max(MAX_PHOTOS, dayPhotos.length) },
                      (_, index) => {
                        const photo = dayPhotos[index];
                        if (photo)
                          return (
                            <motion.div
                              className="photo-slot"
                              key={
                                photoKey(photo) +
                                ":" +
                                dayPhotos
                                  .slice(0, index)
                                  .filter((item) => item === photo).length
                              }
                              layout={!reduceMotion}
                              initial={{
                                opacity: 0,
                                scale: reduceMotion ? 1 : 0.96,
                                y: reduceMotion ? 0 : 4,
                              }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{
                                opacity: 0,
                                scale: reduceMotion ? 1 : 0.96,
                                pointerEvents: "none",
                              }}
                              transition={{ duration: motionDuration }}
                            >
                              <button
                                className={
                                  "thumbnail " +
                                  (shownIndex === index ? "active" : "")
                                }
                                aria-label={"Show photo " + (index + 1)}
                                aria-pressed={shownIndex === index}
                                onClick={() =>
                                  setShown({ key: selectedKey, index })
                                }
                              >
                                <PhotoImage photo={photo} alt="" />
                              </button>
                              <button
                                className="slot-remove"
                                aria-label={"Remove photo " + (index + 1)}
                                disabled={busy}
                                onClick={() => void removePhoto(index)}
                              >
                                ×
                              </button>
                            </motion.div>
                          );
                        if (isFuture) return null;
                        if (index === dayPhotos.length)
                          return (
                            <button
                              key={"empty-" + index}
                              className="slot-add"
                              aria-label="Add a photo"
                              disabled={!canAdd}
                              onClick={() => inputRef.current?.click()}
                            >
                              +
                            </button>
                          );
                        return (
                          <span
                            key={"empty-" + index}
                            className="slot-empty"
                            aria-hidden="true"
                          />
                        );
                      },
                    )}
                  </AnimatePresence>
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/*"
                  className="file-input"
                  onChange={(event) =>
                    void saveFiles(Array.from(event.target.files ?? []))
                  }
                />
                {!isFuture && (
                  <button
                    className="primary-button"
                    disabled={!canAdd}
                    onClick={() => inputRef.current?.click()}
                  >
                    {busy
                      ? "Saving…"
                      : dayPhotos.length >= MAX_PHOTOS
                        ? "Photo added"
                        : "+ Add photo"}
                  </button>
                )}
              </>
            )}
            {notice.key === selectedKey && notice.text && (
              <p className="upload-notice" role="status">
                {notice.text}
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <p className="privacy-note">
              Your photos and plans stay in this browser on this device.
            </p>
          </aside>
        </div>
        <footer>
          COLLECT THE LITTLE MEMORIES <span>✳</span> ONE DAY AT A TIME
        </footer>
      </main>
    </div>
  );
}

export default App;
