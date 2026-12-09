import { useEffect, useId, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { Anchor, Download, FileSpreadsheet, Languages, Plus, Trash2 } from "lucide-react";
import {
  billsFromRows,
  buildDevan,
  buildOut,
  buildUmc,
  containerFromName,
  containerFromRows,
  downloadText,
  todayDdmmyyyy,
  type Bill,
} from "./lib/destin8";

type Language = "zh" | "en";
type StoredCombo = { value: string; options: string[] };

const copy = {
  zh: {
    kicker: "中英货代 · DESTIN8",
    title: "一份舱单，三份可导入文件",
    lead: "将客户提供的对应 Manifest 转换为 UMC、Devan 和 Out。件数、UCN、品名截断及体积小数按表头自动识别；UMC 的 Marks 取自原文件的 Customer Reference。所有 Excel 数据仅在本机处理，不会上传。",
    drop: "选择客户提供的 Manifest Excel",
    dropHint: ".xlsx / .xls，自动识别 Unit-ID、CTNs / Position 和 Customer Reference 标题",
    ucn: "UCN 前 9 位",
    date: "操作日期",
    dateHint: "DDMMYYYY",
    haulier: "Haulier Name",
    container: "ContainerID / 柜号",
    umcDetails: "UMC 基础信息",
    port: "Port",
    cargoBroker: "CargoBroker",
    agentRef: "AgentRef",
    addOption: "保存为选项",
    saved: "已保存",
    optionsHint: "可直接输入新值；保存后可从下拉建议中再次选择。",
    bills: "有效分单",
    pkgs: "总件数",
    none: "还没有舱单",
    noneHint: "选择 Excel 后，这里会显示分单预览并生成三个文件。",
    umc: "UMC 导入文件",
    umcHint: "ContainerID、Port、CargoBroker、AgentRef 位于前四列；UMC 的 Marks 取自源文件同一分单的 Customer Reference，源文件自带的 Marks 列不参与此映射。",
    devan: "Devan 清单",
    devanHint: "除最后一行外 completeTheDevan 为 N，最后一行为 Y。rob 全为 N。",
    out: "Out 交接",
    outHint: "ucn0 和 packages0 与 Devan 对齐，haulierName0 使用 Haulier Name 设置。",
    preview: "分单预览",
    marks: "Marks",
    description: "品名",
    lang: "EN",
    badUcn: "UCN 必须是 9 位数字",
    noContainer: "请确认或手动填写 ContainerID 后再生成 UMC。",
    empty: "没有读到有效分单（已跳过 TOTAL）",
    readError: "文件读取失败，请确认文件是有效的 Excel 舱单。",
    download: "下载",
    saveError: "保存选项失败，请检查浏览器存储权限。",
    deleteOption: "删除当前保存的选项",
  },
  en: {
    kicker: "CN–EN FORWARDERS · DESTIN8",
    title: "One manifest, three import files",
    lead: "Convert the corresponding manifest supplied by the customer into UMC, Devan and Out. Package counts, UCNs, descriptions and cube decimals are mapped from workbook headers. The UMC output field Marks is populated from the source Customer Reference column. Files stay on this device and are never uploaded.",
    drop: "Choose the customer manifest Excel",
    dropHint: ".xlsx / .xls. Detects Unit-ID, CTNs / Position and Customer Reference headers.",
    ucn: "UCN first 9 digits",
    date: "Operation date",
    dateHint: "DDMMYYYY",
    haulier: "Haulier Name",
    container: "ContainerID",
    umcDetails: "UMC details",
    port: "Port",
    cargoBroker: "CargoBroker",
    agentRef: "AgentRef",
    addOption: "Save option",
    saved: "Saved",
    optionsHint: "Type a new value, then save it to reuse it from the suggestions.",
    bills: "Bills",
    pkgs: "Packages",
    none: "No manifest yet",
    noneHint: "Choose an Excel file. Bill preview and three downloads will appear here.",
    umc: "UMC import file",
    umcHint: "ContainerID, Port, CargoBroker and AgentRef occupy the first four columns. UMC Marks is populated from the matching source Customer Reference value; the source Marks column is ignored for this mapping.",
    devan: "Devan list",
    devanHint: "completeTheDevan is N on every row except the last, which is Y. rob is N.",
    out: "Out handover",
    outHint: "ucn0 and packages0 match Devan. haulierName0 uses the saved Haulier Name setting.",
    preview: "Bill preview",
    marks: "Marks",
    description: "Description",
    lang: "中文",
    badUcn: "UCN prefix must be exactly 9 digits",
    noContainer: "Confirm or enter a ContainerID before generating UMC.",
    empty: "No usable bills (TOTAL rows are skipped)",
    readError: "Could not read this file. Please choose a valid Excel manifest.",
    download: "Download",
    saveError: "Could not save this option. Check browser storage permissions.",
    deleteOption: "Delete the selected saved option",
  },
} as const;

function readStoredCombo(key: string): StoredCombo {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { value: "", options: [] };
    const parsed = JSON.parse(raw) as Partial<StoredCombo>;
    return {
      value: typeof parsed.value === "string" ? parsed.value : "",
      options: Array.isArray(parsed.options)
        ? parsed.options.filter((item): item is string => typeof item === "string")
        : [],
    };
  } catch {
    return { value: "", options: [] };
  }
}

function usePersistentCombo(key: string) {
  const [stored, setStored] = useState<StoredCombo>(() => readStoredCombo(key));

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(stored));
    } catch {
      // The current value remains usable for this session if storage is disabled.
    }
  }, [key, stored]);

  return {
    value: stored.value,
    options: stored.options,
    setValue: (value: string) => setStored((current) => ({ ...current, value })),
    saveOption: () => {
      const value = stored.value.trim();
      if (!value) return false;
      setStored((current) => {
        const exists = current.options.some((item) => item.toLowerCase() === value.toLowerCase());
        return exists ? current : { ...current, options: [...current.options, value] };
      });
      return true;
    },
    removeOption: () => {
      const value = stored.value.trim();
      setStored((current) => ({
        ...current,
        options: current.options.filter((item) => item.toLowerCase() !== value.toLowerCase()),
      }));
    },
  };
}

function usePersistentValue(key: string, fallback: string) {
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch {
      return fallback;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Keep the in-memory value for this session.
    }
  }, [key, value]);

  return [value, setValue] as const;
}

export default function App() {
  const [lang, setLang] = useState<Language>("zh");
  const t = copy[lang];
  const [bills, setBills] = useState<Bill[]>([]);
  const [fileName, setFileName] = useState("");
  const [prefix, setPrefix] = useState("");
  const [date, setDate] = useState(todayDdmmyyyy());
  const [haulier, setHaulier] = usePersistentValue("destin8.haulierName", "");
  const [container, setContainer] = useState("");
  const port = usePersistentCombo("destin8.port");
  const cargoBroker = usePersistentCombo("destin8.cargoBroker");
  const agentRef = usePersistentCombo("destin8.agentRef");
  const [error, setError] = useState("");

  const validPrefix = /^\d{9}$/.test(prefix.trim());
  const totalPackages = useMemo(() => bills.reduce((sum, bill) => sum + bill.packages, 0), [bills]);

  async function onExcel(file: File) {
    setError("");
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("No worksheet found");
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: "" }) as unknown[][];
      const nextBills = billsFromRows(rows);
      setBills(nextBills);
      setFileName(file.name);
      setContainer(containerFromRows(rows) || containerFromName(file.name));
      if (nextBills.length === 0) setError(t.empty);
    } catch {
      setBills([]);
      setFileName(file.name);
      setContainer(containerFromName(file.name));
      setError(t.readError);
    }
  }

  function save(kind: "umc" | "devan" | "out") {
    setError("");
    if (kind !== "umc" && !validPrefix) {
      setError(t.badUcn);
      return;
    }
    if (kind === "umc" && !container.trim()) {
      setError(t.noContainer);
      return;
    }

    const stem = (container.trim() || "manifest").replace(/[^\w.-]+/g, "_");
    if (kind === "umc") {
      downloadText(
        `${stem}_UMC.csv`,
        buildUmc(bills, container, port.value, cargoBroker.value, agentRef.value),
      );
    }
    if (kind === "devan") downloadText(`${stem}_Devan.csv`, buildDevan(bills, prefix.trim(), date.trim()));
    if (kind === "out") downloadText(`${stem}_out.csv`, buildOut(bills, prefix.trim(), haulier.trim()));
  }

  return (
    <main className="page-shell">
      <header className="page-header">
        <div>
          <p className="kicker"><Anchor size={15} aria-hidden="true" /> {t.kicker}</p>
          <h1>{t.title}</h1>
          <p className="lead">{t.lead}</p>
        </div>
        <button className="language-button" type="button" onClick={() => setLang(lang === "zh" ? "en" : "zh")}>
          <Languages size={16} aria-hidden="true" /> {t.lang}
        </button>
      </header>

      <section className="workspace-grid">
        <aside className="settings-column">
          <label className="file-card">
            <span className="file-title"><FileSpreadsheet size={19} aria-hidden="true" /> {t.drop}</span>
            <span className="field-hint">{t.dropHint}</span>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void onExcel(file);
                event.currentTarget.value = "";
              }}
            />
            {fileName ? <span className="selected-file">{fileName}</span> : null}
          </label>

          <section className="settings-card">
            <h2>{t.umcDetails}</h2>
            <p className="field-hint">{t.optionsHint}</p>
            <div className="field-stack">
              <SavedCombo label={t.port} value={port.value} options={port.options} onChange={port.setValue} onSave={port.saveOption} onRemove={port.removeOption} saveLabel={t.addOption} removeLabel={t.deleteOption} savedLabel={t.saved} />
              <SavedCombo label={t.cargoBroker} value={cargoBroker.value} options={cargoBroker.options} onChange={cargoBroker.setValue} onSave={cargoBroker.saveOption} onRemove={cargoBroker.removeOption} saveLabel={t.addOption} removeLabel={t.deleteOption} savedLabel={t.saved} />
              <SavedCombo label={t.agentRef} value={agentRef.value} options={agentRef.options} onChange={agentRef.setValue} onSave={agentRef.saveOption} onRemove={agentRef.removeOption} saveLabel={t.addOption} removeLabel={t.deleteOption} savedLabel={t.saved} />
            </div>
          </section>

          <section className="settings-card field-grid">
            <Field label={t.ucn} value={prefix} onChange={setPrefix} mono />
            <Field label={t.date} hint={t.dateHint} value={date} onChange={setDate} mono />
            <Field label={t.haulier} value={haulier} onChange={setHaulier} />
            <Field label={t.container} value={container} onChange={setContainer} mono />
          </section>
          {error ? <p className="error-message" role="alert">{error}</p> : null}
        </aside>

        <section className="results-column">
          <div className="stats-row">
            <Stat label={t.bills} value={String(bills.length)} />
            <Stat label={t.pkgs} value={String(totalPackages)} />
          </div>

          {bills.length === 0 ? (
            <div className="empty-state">
              <h2>{t.none}</h2>
              <p>{t.noneHint}</p>
            </div>
          ) : (
            <>
              <div className="output-grid">
                <OutputCard title={t.umc} hint={t.umcHint} action={t.download} onClick={() => save("umc")} />
                <OutputCard title={t.devan} hint={t.devanHint} action={t.download} onClick={() => save("devan")} />
                <OutputCard title={t.out} hint={t.outHint} action={t.download} onClick={() => save("out")} />
              </div>
              <h2 className="preview-title">{t.preview}</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      {["#", "UCN", "Pkgs", "Kgs", t.description, "Cube", t.marks].map((heading) => (
                        <th key={heading}>{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bills.slice(0, 20).map((bill, index) => (
                      <tr key={`${index}-${bill.description}`}>
                        <td>{index + 1}</td>
                        <td>{validPrefix ? `${prefix.trim()}${String(index + 1).padStart(3, "0")}` : "—"}</td>
                        <td>{bill.packages}</td>
                        <td>{bill.weight}</td>
                        <td>{bill.description}</td>
                        <td>{bill.cube}</td>
                        <td>{bill.marks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </section>
      <footer className="privacy-note">Destin8 Desk · Local processing · No manifest upload</footer>
    </main>
  );
}

function SavedCombo({
  label,
  value,
  options,
  onChange,
  onSave,
  onRemove,
  saveLabel,
  removeLabel,
  savedLabel,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  onSave: () => boolean;
  onRemove: () => void;
  saveLabel: string;
  removeLabel: string;
  savedLabel: string;
}) {
  const listId = useId();
  const [notice, setNotice] = useState(false);
  return (
    <div className="field-block">
      <label className="field-label" htmlFor={`${listId}-input`}>{label}</label>
      <div className="combo-row">
        <input id={`${listId}-input`} list={listId} value={value} onChange={(event) => { onChange(event.target.value); setNotice(false); }} />
        <datalist id={listId}>
          {options.map((option) => <option key={option} value={option} />)}
        </datalist>
        <button className="icon-button" type="button" title={saveLabel} aria-label={saveLabel} onClick={() => setNotice(onSave())}>
          <Plus size={16} aria-hidden="true" />
        </button>
        {options.some((option) => option.toLowerCase() === value.trim().toLowerCase()) ? (
          <button className="icon-button muted-icon" type="button" title={removeLabel} aria-label={removeLabel} onClick={onRemove}>
            <Trash2 size={15} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {notice ? <span className="saved-hint">{savedLabel}</span> : null}
    </div>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
  mono,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  mono?: boolean;
}) {
  return (
    <label className="field-block">
      <span className="field-label">{label}</span>
      <input className={mono ? "mono-input" : ""} value={value} onChange={(event) => onChange(event.target.value)} />
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="stat"><span>{label}</span><strong>{value}</strong></div>;
}

function OutputCard({ title, hint, action, onClick }: { title: string; hint: string; action: string; onClick: () => void }) {
  return (
    <article className="output-card">
      <h2>{title}</h2>
      <p>{hint}</p>
      <button type="button" onClick={onClick}><Download size={15} aria-hidden="true" /> {action}</button>
    </article>
  );
}
