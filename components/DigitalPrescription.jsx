"use client";

import { useEffect, useRef, useState } from "react";

const sampleText = `Tab Augmentin 625 mg --- 1-0-1 after food 5 days
Tab Pan D 40 mg --- 1-0-0 before breakfast 5 days
Syrup Ascoril LS 5 ml --- three times daily 7 days
Advice: Steam inhalation twice daily and drink warm fluids`;

const emptyMedicine = {
  name: "",
  strength: "",
  dosage: "",
  duration: "",
  instructions: ""
};

function isBlankMedicine(medicine) {
  return !medicine.name && !medicine.strength && !medicine.dosage && !medicine.duration && !medicine.instructions;
}

function reviewItemToMedicine(item) {
  return {
    name: item.selectedName || item.name,
    strength: item.strength,
    dosage: item.dosage,
    duration: item.duration,
    instructions: item.instructions
  };
}

function parseMedicineLine(line) {
  const cleaned = line.trim();
  const strengthMatch = cleaned.match(/\b(\d+(?:\.\d+)?\s?(?:mg|mcg|g|ml|iu))\b/i);
  const dosageMatch =
    cleaned.match(/\b\d\s*-\s*\d\s*-\s*\d\b/) ||
    cleaned.match(/\b(?:od|bd|tds|qid|hs|sos|stat|once daily|twice daily|three times daily)\b/i);
  const durationMatch = cleaned.match(/(?:x\s*|for\s*)?(\d+\s*(?:day|days|week|weeks|month|months))\b/i);
  const instructions = /before/i.test(cleaned) ? "Before food" : /after/i.test(cleaned) ? "After food" : "";
  const name = cleaned
    .replace(/^(tab|tablet|cap|capsule|syrup|inj|injection)\s+/i, "")
    .replace(strengthMatch?.[0] || "", "")
    .replace(dosageMatch?.[0] || "", "")
    .replace(durationMatch?.[0] || "", "")
    .replace(/\b(before|after)\s+(food|breakfast|lunch|dinner)\b/gi, "")
    .replace(/\b(x|for)\b/gi, "")
    .replace(/[-–—]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    rawLine: cleaned,
    name: name || cleaned,
    strength: strengthMatch?.[0] || "",
    dosage: dosageMatch?.[0]?.replace(/\s+/g, "") || "",
    duration: durationMatch?.[1] || "",
    instructions
  };
}

function parsePrescriptionText(text) {
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const adviceLine = lines.find((line) => /^advice:/i.test(line));
  const medicineLines = lines.filter((line) => !/^advice:/i.test(line));

  return {
    medicines: medicineLines.length ? medicineLines.map(parseMedicineLine) : [],
    advice: adviceLine ? adviceLine.replace(/^advice:\s*/i, "") : "Hydration, rest, and follow-up if symptoms persist.",
    confidence: medicineLines.length ? "Parsed" : "Needs review"
  };
}

function MedicineNameInput({ index, value, onChange }) {
  const [suggestions, setSuggestions] = useState([]);
  const visibleSuggestions = value.trim().length < 2 ? [] : suggestions;

  useEffect(() => {
    if (value.trim().length < 2) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/medicines?q=${encodeURIComponent(value)}`, {
          signal: controller.signal
        });
        const data = await response.json();
        setSuggestions(data.names || []);
      } catch (error) {
        if (error.name !== "AbortError") {
          setSuggestions([]);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [value]);

  return (
    <>
      <input list={`medicine-suggestions-${index}`} value={value} onChange={(event) => onChange(event.target.value)} />
      <datalist id={`medicine-suggestions-${index}`}>
        {visibleSuggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </>
  );
}

export default function DigitalPrescription() {
  const canvasRef = useRef(null);
  const signatureCanvasRef = useRef(null);
  const strokesRef = useRef([]);
  const signatureStrokesRef = useRef([]);
  const currentStrokeRef = useRef([]);
  const currentSignatureStrokeRef = useRef([]);
  const drawingRef = useRef(false);
  const signingRef = useRef(false);
  const toolRef = useRef("pen");

  const initialPrescription = parsePrescriptionText(sampleText);
  const [activeTool, setActiveTool] = useState("pen");
  const [penSize, setPenSize] = useState(5);
  const [status, setStatus] = useState("Draft");
  const [confidence, setConfidence] = useState(initialPrescription.confidence);
  const [recognizedText, setRecognizedText] = useState(sampleText);
  const [medicines, setMedicines] = useState(initialPrescription.medicines);
  const [reviewItems, setReviewItems] = useState([]);
  const [advice, setAdvice] = useState(initialPrescription.advice);
  const [jsonOutput, setJsonOutput] = useState("");
  const [recognitionMessage, setRecognitionMessage] = useState("");
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState("");
  const [patient, setPatient] = useState({
    name: "Aarav Sharma",
    age: "42",
    sex: "Male",
    date: new Date().toISOString().slice(0, 10)
  });

  useEffect(() => {
    toolRef.current = activeTool;
  }, [activeTool]);

  function canvasContext() {
    return canvasRef.current?.getContext("2d");
  }

  function signatureContext() {
    return signatureCanvasRef.current?.getContext("2d");
  }

  function getPoint(event) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();

    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      size: penSize,
      tool: toolRef.current
    };
  }

  function drawStroke(stroke) {
    const ctx = canvasContext();
    if (!ctx || stroke.length < 2) return;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = stroke[0].tool === "eraser" ? "#fffdf7" : "#172126";
    ctx.lineWidth = stroke[0].tool === "eraser" ? stroke[0].size * 3 : stroke[0].size;
    ctx.beginPath();
    ctx.moveTo(stroke[0].x, stroke[0].y);
    stroke.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
    ctx.stroke();
    ctx.restore();
  }

  function drawSignatureStroke(stroke) {
    const ctx = signatureContext();
    if (!ctx || stroke.length < 2) return;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#172126";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(stroke[0].x, stroke[0].y);
    stroke.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
    ctx.stroke();
    ctx.restore();
  }

  function redrawCanvas() {
    const canvas = canvasRef.current;
    const ctx = canvasContext();
    if (!canvas || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    strokesRef.current.forEach(drawStroke);
  }

  function clearWritingPad() {
    strokesRef.current = [];
    setReviewItems([]);
    redrawCanvas();
    setRecognizedText("");
    setRecognitionMessage("");
    setStatus("Ready for next medicine");
  }

  function getSignaturePoint(event) {
    const canvas = signatureCanvasRef.current;
    const rect = canvas.getBoundingClientRect();

    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height
    };
  }

  function startSignature(event) {
    event.preventDefault();
    signingRef.current = true;
    currentSignatureStrokeRef.current = [getSignaturePoint(event)];
  }

  function continueSignature(event) {
    if (!signingRef.current) return;
    event.preventDefault();
    currentSignatureStrokeRef.current.push(getSignaturePoint(event));
    drawSignatureStroke(currentSignatureStrokeRef.current.slice(-2));
  }

  function stopSignature() {
    if (!signingRef.current) return;
    signingRef.current = false;

    if (currentSignatureStrokeRef.current.length > 1) {
      signatureStrokesRef.current = [...signatureStrokesRef.current, currentSignatureStrokeRef.current];
      setSignatureDataUrl(signatureCanvasRef.current.toDataURL("image/png"));
    }
    currentSignatureStrokeRef.current = [];
  }

  function clearSignature() {
    const canvas = signatureCanvasRef.current;
    const ctx = signatureContext();
    if (!canvas || !ctx) return;

    signatureStrokesRef.current = [];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setSignatureDataUrl("");
  }

  function startDrawing(event) {
    event.preventDefault();
    drawingRef.current = true;
    currentStrokeRef.current = [getPoint(event)];
  }

  function continueDrawing(event) {
    if (!drawingRef.current) return;
    event.preventDefault();
    currentStrokeRef.current.push(getPoint(event));
    drawStroke(currentStrokeRef.current.slice(-2));
  }

  function stopDrawing() {
    if (!drawingRef.current) return;
    drawingRef.current = false;

    if (currentStrokeRef.current.length > 1) {
      strokesRef.current = [...strokesRef.current, currentStrokeRef.current];
      setStatus("Handwriting captured");
    }
    currentStrokeRef.current = [];
  }

  async function normalizeMedicineRows(rows) {
    try {
      const response = await fetch("/api/normalize-medicines", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ medicines: rows })
      });

      if (!response.ok) return rows;

      const data = await response.json();
      return data.medicines || rows;
    } catch {
      return rows;
    }
  }

  async function buildReviewItems(rows) {
    return Promise.all(
      rows.map(async (row) => {
        try {
          const response = await fetch(`/api/medicines?q=${encodeURIComponent(`${row.name} ${row.strength}`)}`);
          const data = await response.json();

          return {
            ...row,
            candidates: data.names || [],
            selectedName: data.names?.[0] || row.name
          };
        } catch {
          return {
            ...row,
            candidates: [],
            selectedName: row.name
          };
        }
      })
    );
  }

  async function analyzePrescriptionText(text = recognizedText) {
    const parsed = parsePrescriptionText(text);
    const reviewRows = await buildReviewItems(parsed.medicines);
    const normalizedMedicines = await normalizeMedicineRows(
      reviewRows.map((row) => ({
        ...row,
        name: row.selectedName || row.name
      }))
    );

    setReviewItems(reviewRows);
    setMedicines(normalizedMedicines.length ? normalizedMedicines : [{ ...emptyMedicine }]);
    setAdvice(parsed.advice);
    setConfidence(parsed.confidence);
    setStatus("Digital Rx ready");
  }

  async function recognizeHandwriting() {
    const canvas = canvasRef.current;
    const hasInk = strokesRef.current.some((stroke) => stroke.some((point) => point.tool === "pen"));
    if (!hasInk) {
      setRecognizedText("Write the prescription on the pad first, or load sample handwriting text.");
      setConfidence("No ink");
      return;
    }

    setIsRecognizing(true);
    setStatus("Recognizing");
    setConfidence("Reading");
    setRecognitionMessage("");

    try {
      const response = await fetch("/api/recognize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          image: canvas.toDataURL("image/png")
        })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Recognition failed.");
      }

      const text = data.recognizedText || "";
      setRecognizedText(text);
      setConfidence(data.confidence ? `${Math.round(data.confidence * 100)}%` : "Recognized");
      setRecognitionMessage(data.warnings?.length ? data.warnings.join(" ") : "Handwriting recognized. Select medicines from the sidebar if needed.");
      setStatus("Recognized");
      await analyzePrescriptionText(text);
    } catch (error) {
      const manualRow = {
        ...emptyMedicine,
        rawLine: "Recognition failed. Type the medicine details here, then choose a match.",
        candidates: [],
        selectedName: ""
      };
      setReviewItems([manualRow]);
      setMedicines((current) => (current.length ? current : [{ ...emptyMedicine }]));
      setConfidence("Manual review");
      setStatus("Manual entry open");
      setRecognitionMessage(`${error.message} You can still type medicine, mg, dose, and days in the sidebar.`);
    } finally {
      setIsRecognizing(false);
    }
  }

  function updateMedicine(index, key, value) {
    setMedicines((current) =>
      current.map((medicine, medicineIndex) => (medicineIndex === index ? { ...medicine, [key]: value } : medicine))
    );
  }

  function updateReviewField(index, key, value) {
    setReviewItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, [key]: value } : item))
    );
    updateMedicine(index, key === "selectedName" ? "name" : key, value);
  }

  function selectReviewCandidate(index, name) {
    setReviewItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, selectedName: name } : item))
    );
    updateMedicine(index, "name", name);
  }

  function applyReviewToPrescription() {
    const currentBatch = reviewItems.map(reviewItemToMedicine).filter((medicine) => !isBlankMedicine(medicine));
    if (!currentBatch.length) {
      setStatus("No medicine to apply");
      return;
    }

    setMedicines(currentBatch);
    setStatus("Prescription updated");
  }

  function confirmCurrentAndNext() {
    applyReviewToPrescription();
    clearWritingPad();
  }

  function exportPrescription() {
    setJsonOutput(
      JSON.stringify(
        {
          patient,
          source: {
            mode: "handwritten_stylus_canvas",
            recognition: "ai_vision_with_local_medicine_matching",
            recognizedText
          },
          medicines,
          advice,
          signature: signatureDataUrl ? "included" : "missing"
        },
        null,
        2
      )
    );
  }

  return (
    <main className="app-shell">
      <section className="workspace" aria-label="Digital prescription workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">SamvaadAI local prototype</p>
            <h1>Digital Prescription</h1>
          </div>
          <div className="status-pill">{status}</div>
        </header>

        <section className="patient-strip" aria-label="Patient information">
          <label>
            Patient
            <input value={patient.name} onChange={(event) => setPatient({ ...patient, name: event.target.value })} />
          </label>
          <label>
            Age
            <input type="number" min="0" value={patient.age} onChange={(event) => setPatient({ ...patient, age: event.target.value })} />
          </label>
          <label>
            Sex
            <select value={patient.sex} onChange={(event) => setPatient({ ...patient, sex: event.target.value })}>
              <option>Male</option>
              <option>Female</option>
              <option>Other</option>
            </select>
          </label>
          <label>
            Date
            <input type="date" value={patient.date} onChange={(event) => setPatient({ ...patient, date: event.target.value })} />
          </label>
        </section>

        <div className="content-grid">
          <section className="write-panel" aria-label="Doctor handwriting pad">
            <div className="panel-heading">
              <div>
                <h2>Handwritten Rx Pad</h2>
                <p>Write: medicine + strength --- dosage + duration. Example: Augmentin 625 mg --- 1-0-1 5 days.</p>
              </div>
              <div className="tool-row" role="toolbar" aria-label="Canvas tools">
                <button className={`icon-button ${activeTool === "pen" ? "active" : ""}`} onClick={() => setActiveTool("pen")} type="button">
                  Pen
                </button>
                <button className={`icon-button ${activeTool === "eraser" ? "active" : ""}`} onClick={() => setActiveTool("eraser")} type="button">
                  Erase
                </button>
                <button
                  className="icon-button"
                  onClick={() => {
                    strokesRef.current = strokesRef.current.slice(0, -1);
                    redrawCanvas();
                  }}
                  type="button"
                >
                  Undo
                </button>
                <button
                  className="icon-button"
                  onClick={() => {
                    clearWritingPad();
                  }}
                  type="button"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className={`pad-review-layout ${reviewItems.length ? "has-review" : ""}`}>
              <div className="canvas-frame">
                <canvas
                  ref={canvasRef}
                  width="1100"
                  height="680"
                  aria-label="Prescription handwriting canvas"
                  onPointerDown={startDrawing}
                  onPointerMove={continueDrawing}
                  onPointerUp={stopDrawing}
                  onPointerCancel={stopDrawing}
                  onPointerLeave={stopDrawing}
                />
                <div className="canvas-watermark">Rx</div>
              </div>

              {reviewItems.length > 0 && (
                <aside className="review-sidebar" aria-label="Recognized medicine review">
                  <div className="review-heading">
                    <h2>Select Medicine</h2>
                    <div className="review-actions">
                      <button onClick={applyReviewToPrescription} type="button">
                        Apply
                      </button>
                      <button className="primary-small" onClick={confirmCurrentAndNext} type="button">
                        Confirm & next
                      </button>
                    </div>
                  </div>
                  <div className="review-list">
                    {reviewItems.map((item, index) => (
                      <article className="review-item" key={`${item.rawLine}-${index}`}>
                        <p className="raw-line">{item.rawLine}</p>
                        <label>
                          Selected name
                          <MedicineNameInput index={`review-${index}`} value={item.selectedName} onChange={(value) => updateReviewField(index, "selectedName", value)} />
                        </label>
                        <div className="mini-grid">
                          <label>
                            Mg
                            <input value={item.strength} onChange={(event) => updateReviewField(index, "strength", event.target.value)} />
                          </label>
                          <label>
                            Dose
                            <input value={item.dosage} onChange={(event) => updateReviewField(index, "dosage", event.target.value)} />
                          </label>
                          <label>
                            Days
                            <input value={item.duration} onChange={(event) => updateReviewField(index, "duration", event.target.value)} />
                          </label>
                        </div>
                        <label>
                          Instructions
                          <input value={item.instructions} onChange={(event) => updateReviewField(index, "instructions", event.target.value)} />
                        </label>
                        <div className="candidate-list">
                          {item.candidates.slice(0, 5).map((name) => (
                            <button className={item.selectedName === name ? "selected-candidate" : ""} key={name} onClick={() => selectReviewCandidate(index, name)} type="button">
                              {name}
                            </button>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                </aside>
              )}
            </div>

            <div className="canvas-controls">
              <label className="range-field">
                Pen size
                <input type="range" min="2" max="18" value={penSize} onChange={(event) => setPenSize(Number(event.target.value))} />
              </label>
              <button className="primary-action" onClick={recognizeHandwriting} type="button">
                {isRecognizing ? "Recognizing..." : "Recognize handwriting"}
              </button>
            </div>
          </section>

          <aside className="ai-panel" aria-label="AI recognition and prescription output">
            <section className="ai-stage">
              <div className="stage-header">
                <h2>AI Recognition</h2>
                <span>{confidence}</span>
              </div>
              <textarea value={recognizedText} spellCheck="false" aria-label="Recognized prescription text" onChange={(event) => setRecognizedText(event.target.value)} />
              {recognitionMessage && <p className="recognition-message">{recognitionMessage}</p>}
              <div className="hint-row">
                <button
                  onClick={() => {
                    setRecognizedText(sampleText);
                    setConfidence("Sample loaded");
                    setReviewItems([]);
                  }}
                  type="button"
                >
                  Load sample text
                </button>
                <button id="parseBtn" onClick={() => analyzePrescriptionText()} type="button">
                  Analyze & generate
                </button>
              </div>
            </section>

            <section className="medicine-stage">
              <div className="stage-header">
                <h2>Prescription Rows</h2>
                <button onClick={() => setMedicines([...medicines, { ...emptyMedicine }])} type="button">
                  Add
                </button>
              </div>
              <div className="medicine-list">
                {medicines.map((medicine, index) => (
                  <article className="medicine-item" key={index}>
                    <label>
                      Name
                      <MedicineNameInput index={index} value={medicine.name} onChange={(value) => updateMedicine(index, "name", value)} />
                    </label>
                    {["strength", "dosage", "duration"].map((key) => (
                      <label key={key}>
                        {key[0].toUpperCase() + key.slice(1)}
                        <input value={medicine[key]} onChange={(event) => updateMedicine(index, key, event.target.value)} />
                      </label>
                    ))}
                    <label className="wide">
                      Instructions
                      <input value={medicine.instructions} onChange={(event) => updateMedicine(index, "instructions", event.target.value)} />
                    </label>
                        <button className="remove-btn" onClick={() => setMedicines(medicines.filter((_, medicineIndex) => medicineIndex !== index))} type="button">
                          Remove
                        </button>
                  </article>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </section>

      <section className="prescription-preview" aria-label="Digital prescription preview">
        <div className="preview-paper">
          <header className="paper-header">
            <div>
              <p className="clinic-name">SamvaadAI Clinic</p>
              <p>Digital prescription generated from handwritten note</p>
            </div>
            <div className="doctor-block">
              <strong>Dr. Meera Rao</strong>
              <span>Reg. No. SMA-20451</span>
            </div>
          </header>

          <div className="paper-meta">
            <span>Patient: {patient.name || "-"}</span>
            <span>
              Age/Sex: {patient.age || "-"} / {patient.sex || "-"}
            </span>
            <span>Date: {patient.date || "-"}</span>
          </div>

          <div className="rx-mark">Rx</div>
          <table>
            <thead>
              <tr>
                <th>Medicine</th>
                <th>Strength</th>
                <th>Dosage</th>
                <th>Duration</th>
                <th>Instructions</th>
              </tr>
            </thead>
            <tbody>
              {medicines.map((medicine, index) => (
                <tr key={index}>
                  <td>{medicine.name || "-"}</td>
                  <td>{medicine.strength || "-"}</td>
                  <td>{medicine.dosage || "-"}</td>
                  <td>{medicine.duration || "-"}</td>
                  <td>{medicine.instructions || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <footer className="paper-footer">
            <p>Advice: {advice}</p>
            <div className="signature-box">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {signatureDataUrl ? <img src={signatureDataUrl} alt="Doctor digital signature" /> : <span>No signature added</span>}
              <div className="signature-line">Doctor signature</div>
            </div>
          </footer>
        </div>
        <section className="signature-panel" aria-label="Digital signature pad">
          <div className="stage-header">
            <h2>Digital Signature</h2>
            <button onClick={clearSignature} type="button">
              Clear
            </button>
          </div>
          <div className="signature-pad">
            <canvas
              ref={signatureCanvasRef}
              width="520"
              height="150"
              aria-label="Doctor digital signature canvas"
              onPointerDown={startSignature}
              onPointerMove={continueSignature}
              onPointerUp={stopSignature}
              onPointerCancel={stopSignature}
              onPointerLeave={stopSignature}
            />
          </div>
        </section>
        <div className="preview-actions">
          <button onClick={() => window.print()} type="button">
            Print / Save PDF
          </button>
          <button onClick={exportPrescription} type="button">
            Export JSON
          </button>
        </div>

        {jsonOutput && (
          <dialog open>
            <form method="dialog">
              <header>
                <h2>Prescription JSON</h2>
                <button onClick={() => setJsonOutput("")} type="button" aria-label="Close">
                  Close
                </button>
              </header>
              <pre>{jsonOutput}</pre>
            </form>
          </dialog>
        )}
      </section>
    </main>
  );
}
