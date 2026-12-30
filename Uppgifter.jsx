import { useState } from "react";
import { CATEGORIES } from "../lib/konstanter.js";
import { todayISO, addDays, daysBetween, fmtDate } from "../lib/datum.js";
import { uid } from "../lib/hjalp.js";
import { S } from "../utseende.js";
import { EmptyNote, StampBadge, PropertyPicker } from "../delar/gemensamt.jsx";

/* ------------------------------ uppgifter ------------------------------ */

function Uppgifter({ state, setState, scopedProps, actor, notify }) {
  const [showForm, setShowForm] = useState(false);
  const ids = new Set(scopedProps.map((p) => p.id));
  const showPropertyTag = scopedProps.length > 1;
  const propName = (id) => state.properties.find((p) => p.id === id)?.name || "";
  const today = todayISO();

  const tasks = state.tasks
    .filter((t) => ids.has(t.propertyId))
    .sort((a, b) => (a.nextDue < b.nextDue ? -1 : 1));

  const markDone = (task) => {
    const nextDue = addDays(today, task.intervalDays);
    const nextTasks = state.tasks.map((t) =>
      t.id === task.id ? { ...t, lastDone: today, lastDoneBy: actor || "Okänd", nextDue } : t
    );
    setState({ ...state, tasks: nextTasks });
    notify(`${task.title} stämplad klar · nästa ${fmtDate(nextDue)}`);
  };

  const removeTask = (id) => setState({ ...state, tasks: state.tasks.filter((t) => t.id !== id) });

  const addTask = (payload) => {
    const nextDue = addDays(today, 0);
    const newTask = { id: uid(), ...payload, lastDone: null, lastDoneBy: null, nextDue: addDays(today, payload.intervalDays) };
    setState({ ...state, tasks: [...state.tasks, newTask] });
    setShowForm(false);
  };

  return (
    <div style={{ animation: "fk-rise .25s ease" }}>
      <div style={S.sectionHead}>
        <h2 style={S.h2}>Återkommande uppgifter</h2>
        <button style={showForm ? S.secondaryBtn : S.addBtn} className="fk-btn" onClick={() => setShowForm((s) => !s)}>
          {showForm ? "Avbryt" : "+ Ny uppgift"}
        </button>
      </div>

      {showForm && <TaskForm properties={scopedProps} onSubmit={addTask} />}

      {tasks.length === 0 ? (
        <EmptyNote text="Inga uppgifter ännu. Lägg till återkommande skötsel, t.ex. snöröjning eller filterbyte." />
      ) : (
        <div style={S.cardGrid}>
          {tasks.map((t) => {
            const overdue = t.nextDue < today;
            const dueSoon = !overdue && daysBetween(today, t.nextDue) <= 7;
            return (
              <div key={t.id} style={{ ...S.taskCard, borderColor: overdue ? "#A62F1E" : "#DDD2BD" }}>
                <div style={S.taskCardTop}>
                  <span style={S.categoryTag}>{t.category}</span>
                  <button
                    onClick={() => removeTask(t.id)}
                    aria-label="Ta bort uppgift"
                    style={S.miniDelete}
                  >
                    ×
                  </button>
                </div>
                <div style={S.taskCardTitle}>
                  {t.title}
                  {showPropertyTag && <span style={S.propertyTag}>{propName(t.propertyId)}</span>}
                </div>
                <div style={S.taskCardMeta}>
                  Var {t.intervalDays}:e dag
                  {t.lastDone && <> · senast {fmtDate(t.lastDone)} av {t.lastDoneBy}</>}
                </div>
                <div style={S.taskCardFooter}>
                  <StampBadge dueDate={t.nextDue} overdue={overdue} dueSoon={dueSoon} />
                  <button style={S.stampBtn} className="fk-btn" onClick={() => markDone(t)}>
                    Stämpla klar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TaskForm({ properties, onSubmit }) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [intervalDays, setIntervalDays] = useState(30);
  const [propertyId, setPropertyId] = useState(properties[0]?.id || "");

  const submit = (e) => {
    e.preventDefault();
    if (!title.trim() || !propertyId) return;
    onSubmit({ title: title.trim(), category, propertyId, intervalDays: Number(intervalDays) || 30 });
  };

  return (
    <form onSubmit={submit} style={S.formPanel}>
      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          Uppgift
          <input
            className="fk-input"
            style={S.input}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="t.ex. Skotta entré"
            required
          />
        </label>
        <PropertyPicker properties={properties} value={propertyId} onChange={setPropertyId} />
      </div>
      <div style={S.formRow} className="fk-form-row">
        <label style={S.label}>
          Kategori
          <select className="fk-input" style={S.input} value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label style={S.label}>
          Intervall (dagar)
          <input
            className="fk-input"
            style={S.input}
            type="number"
            min="1"
            value={intervalDays}
            onChange={(e) => setIntervalDays(e.target.value)}
          />
        </label>
      </div>
      <button type="submit" style={S.addBtn} className="fk-btn">Spara uppgift</button>
    </form>
  );
}
