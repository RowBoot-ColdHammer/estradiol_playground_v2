/*
 * Estradiol Playground v2 Unified — dose-table DOM editing.
 * Imports shared state and custom-schedule helpers.
 */

import {
  $,
  E,
  MODEL_DEFAULTS,
  state,
  esc,
  trimNumber,
  isInjectionModel,
  normalizeCustomRow,
  modelOptions,
  frequencyText,
  customRepeatCount,
} from "./context.js";
import { markEdited, readCustomRows, buildCustomSchedule } from "./controls.js";

/* ------------------------------------------------------------------ */
/* Old interface tables                                               */
/* ------------------------------------------------------------------ */

function bindRowNumber(input, row, field) {
  input.addEventListener("input", () => {
    row[field] = input.value === "" ? NaN : Number(input.value);
    markEdited();
  });
}
function renderRepeatedTable() {
  const tbody = $("repeated-body");
  if (!state.repeatedRows.length) {
    tbody.innerHTML =
      '<tr><td colspan="6" class="empty-table-message">No repeated doses. Use “+ Add repeated dose” or choose a preset.</td></tr>';
    return;
  }
  tbody.innerHTML = state.repeatedRows
    .map((row, index) => {
      const info = E.getModelInfo(row.model);
      const fixed = info.fixedEveryDays !== null;
      const units = info.intervalUnits
        .map(
          (u) =>
            '<option value="' +
            u +
            '"' +
            (u === row.everyUnit ? " selected" : "") +
            ">" +
            u +
            "</option>",
        )
        .join("");
      return (
        '<tr data-index="' +
        index +
        '">' +
        '<td class="visibility-col"><input type="checkbox" data-field="showCurve" aria-label="Show curve"' +
        (row.showCurve ? " checked" : "") +
        "></td>" +
        '<td class="visibility-col"><input type="checkbox" data-field="showBand" aria-label="Show uncertainty band"' +
        (row.showBand ? " checked" : "") +
        "></td>" +
        '<td><div class="cell-line"><input type="number" data-field="dose" inputmode="decimal" min="0.01" step="any" value="' +
        trimNumber(row.dose) +
        '" aria-label="Dose"><span class="dose-unit">' +
        esc(info.doseUnit) +
        "</span></div></td>" +
        '<td><div class="cell-line"><input type="number" data-field="every" inputmode="decimal" min="0.01" step="any" value="' +
        trimNumber(row.every) +
        '"' +
        (fixed ? " disabled" : "") +
        ' aria-label="Repeat every"><select class="unit-select" data-field="everyUnit"' +
        (fixed || info.intervalUnits.length < 2 ? " disabled" : "") +
        ' aria-label="Repeat unit">' +
        units +
        "</select></div></td>" +
        '<td><select class="model-select" data-field="model" aria-label="Model">' +
        modelOptions(row.model) +
        "</select></td>" +
        '<td><button type="button" class="delete-row" data-action="delete" title="Delete row" aria-label="Delete repeated dose">×</button></td>' +
        "</tr>"
      );
    })
    .join("");
  tbody.querySelectorAll("tr[data-index]").forEach((tr) => {
    const row = state.repeatedRows[Number(tr.dataset.index)];
    const dose = tr.querySelector('[data-field="dose"]');
    const every = tr.querySelector('[data-field="every"]');
    bindRowNumber(dose, row, "dose");
    bindRowNumber(every, row, "every");
    tr.querySelector('[data-field="showCurve"]').addEventListener("change", (e) => {
      row.showCurve = e.target.checked;
      markEdited();
    });
    tr.querySelector('[data-field="showBand"]').addEventListener("change", (e) => {
      row.showBand = e.target.checked;
      markEdited();
    });
    tr.querySelector('[data-field="everyUnit"]').addEventListener("change", (e) => {
      row.everyUnit = e.target.value;
      markEdited();
    });
    tr.querySelector('[data-field="model"]').addEventListener("change", (e) => {
      const modelId = e.target.value;
      const defaults = MODEL_DEFAULTS[modelId];
      row.model = modelId;
      row.dose = defaults.dose;
      row.every = defaults.every;
      row.everyUnit = defaults.everyUnit;
      renderRepeatedTable();
      markEdited();
    });
    tr.querySelector('[data-action="delete"]').addEventListener("click", () => {
      state.repeatedRows.splice(Number(tr.dataset.index), 1);
      renderRepeatedTable();
      markEdited();
    });
  });
}

function renderCustomTable() {
  const tbody = $("custom-body");
  if (!state.customRows.length) {
    tbody.innerHTML =
      '<tr><td colspan="5" class="empty-table-message">No custom doses. Use “+ Add custom dose” for a finite schedule.</td></tr>';
    return;
  }
  const initialValid = readCustomRows();
  const initialSchedule = buildCustomSchedule(initialValid);
  const initialStarts = new Map(
    initialValid.map((row, i) => [row.index, initialSchedule.starts[i]]),
  );
  tbody.innerHTML = state.customRows
    .map((row, index) => {
      const info = E.getModelInfo(row.model);
      const repeated = info.route !== "injection";
      const count = repeated ? customRepeatCount(row) : 0;
      const main =
        '<tr data-index="' +
        index +
        '" class="' +
        (repeated ? "custom-entry is-repeat" : "custom-entry") +
        '">' +
        '<td><div class="cell-line"><input type="number" data-field="dose" inputmode="decimal" min="0.01" step="any" value="' +
        trimNumber(row.dose) +
        '" aria-label="Custom dose"><span class="dose-unit">' +
        esc(info.doseUnit) +
        "</span></div></td>" +
        '<td><div class="cell-line"><input type="number" data-field="time" inputmode="decimal" min="0" step="any" value="' +
        trimNumber(row.time) +
        '" aria-label="Dose time"></div></td>' +
        '<td><div class="cell-line"><select class="unit-select" data-field="timeUnit" aria-label="Time unit"><option value="days"' +
        ((row.timeUnit || "days") === "days" ? " selected" : "") +
        '>days</option><option value="hours"' +
        (row.timeUnit === "hours" ? " selected" : "") +
        ">hours</option></select></div></td>" +
        '<td><select class="model-select" data-field="model" aria-label="Model">' +
        modelOptions(row.model) +
        "</select></td>" +
        '<td><button type="button" class="delete-row" data-action="delete" title="Delete row" aria-label="Delete custom dose">×</button></td>' +
        "</tr>";
      const detail = repeated
        ? '<tr class="custom-days-row" data-entry-index="' +
          index +
          '"><td colspan="5">' +
          '<div class="custom-days-line">' +
          '<span class="frequency-reading">' +
          esc(frequencyText(row)) +
          "</span>" +
          '<span class="start-reading">starts day ' +
          esc(trimNumber(Number((initialStarts.get(index) ?? 0).toFixed(3)))) +
          "</span>" +
          '<label class="days-field">use for <input type="number" data-field="days" inputmode="numeric" min="1" max="3650" step="1" value="' +
          trimNumber(Number(row.days)) +
          '" aria-label="How many days to use this medicine"> days</label>' +
          '<span class="dose-count-reading">= ' +
          count +
          " dose" +
          (count === 1 ? "" : "s") +
          " total</span>" +
          "</div></td></tr>"
        : "";
      return main + detail;
    })
    .join("");
  const refreshCustomReadouts = () => {
    const valid = readCustomRows();
    const schedule = buildCustomSchedule(valid);
    const starts = new Map(valid.map((row, i) => [row.index, schedule.starts[i]]));
    state.customRows.forEach((row, index) => {
      const detail = tbody.querySelector('.custom-days-row[data-entry-index="' + index + '"]');
      if (!detail) {
        return;
      }
      detail.querySelector(".frequency-reading").textContent = frequencyText(row);
      const count = customRepeatCount(row);
      detail.querySelector(".dose-count-reading").textContent =
        "= " + count + " dose" + (count === 1 ? "" : "s") + " total";
      const start = starts.get(index);
      detail.querySelector(".start-reading").textContent = Number.isFinite(start)
        ? "starts day " + trimNumber(Number(start.toFixed(3)))
        : "starts —";
    });
  };
  tbody.querySelectorAll("tr[data-index]").forEach((tr) => {
    const row = state.customRows[Number(tr.dataset.index)];
    bindRowNumber(tr.querySelector('[data-field="dose"]'), row, "dose");
    const timeInput = tr.querySelector('[data-field="time"]');
    bindRowNumber(timeInput, row, "time");
    if (!isInjectionModel(row.model)) {
      timeInput.addEventListener("input", refreshCustomReadouts);
    }
    tr.querySelector('[data-field="timeUnit"]').addEventListener("change", (e) => {
      row.timeUnit = e.target.value;
      renderCustomTable();
      markEdited();
    });
    tr.querySelector('[data-field="model"]').addEventListener("change", (e) => {
      const modelId = e.target.value;
      const defaults = MODEL_DEFAULTS[modelId];
      row.model = modelId;
      row.dose = defaults.dose;
      row.time = defaults.customTime;
      row.timeUnit = defaults.customUnit;
      if (isInjectionModel(modelId)) {
        delete row.days;
      } else if (!(Number(row.days) > 0)) {
        row.days = defaults.customDays || 7;
      }
      renderCustomTable();
      markEdited();
    });
    tr.querySelector('[data-action="delete"]').addEventListener("click", () => {
      state.customRows.splice(Number(tr.dataset.index), 1);
      renderCustomTable();
      markEdited();
    });
  });
  tbody.querySelectorAll(".custom-days-row").forEach((tr) => {
    const row = state.customRows[Number(tr.dataset.entryIndex)];
    const daysInput = tr.querySelector('[data-field="days"]');
    daysInput.addEventListener("input", () => {
      row.days = daysInput.value === "" ? NaN : Number(daysInput.value);
      // Update only the calculated count and frequency without rebuilding
      // the row, so the cursor stays inside the input while typing.
      refreshCustomReadouts();
      markEdited();
    });
  });
}

function defaultModelForTab() {
  if (state.activeGroup === "transdermal") {
    return "gel";
  }
  if (state.activeGroup === "oral") {
    return "oral";
  }
  if (state.activeGroup === "sublingual") {
    return "sublingual";
  }
  return "EV";
}
function addRepeatedRow() {
  const model = defaultModelForTab();
  const d = MODEL_DEFAULTS[model];
  state.repeatedRows.push({
    model,
    dose: d.dose,
    every: d.every,
    everyUnit: d.everyUnit,
    showCurve: true,
    showBand: true,
  });
  renderRepeatedTable();
  markEdited();
}
function addCustomRow() {
  const previous = state.customRows.length ? state.customRows[state.customRows.length - 1] : null;
  if (previous && MODEL_DEFAULTS[previous.model]) {
    state.customRows.push(normalizeCustomRow({ ...previous }));
  } else {
    const model = defaultModelForTab();
    const d = MODEL_DEFAULTS[model];
    state.customRows.push(
      normalizeCustomRow({ model, dose: d.dose, time: d.customTime, timeUnit: d.customUnit }),
    );
  }
  renderCustomTable();
  markEdited();
}
export {
  bindRowNumber,
  renderRepeatedTable,
  renderCustomTable,
  defaultModelForTab,
  addRepeatedRow,
  addCustomRow,
};
