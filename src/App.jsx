import React, { useState, useEffect, Suspense, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useGLTF, Html, Environment } from "@react-three/drei";
import * as THREE from "three";

/* ================== BRAND ICON ================== */
function Stetho({ className = "w-7 h-7" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path d="M7 3v5a4 4 0 1 0 8 0V3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
      <path d="M7 8c0 4 5 4 5 9 0 2.761 2.239 5 5 5s5-2.239 5-5-2.239-5-5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
      <circle cx="17" cy="17" r="2.3" stroke="currentColor" strokeWidth="1.7"/>
      <path d="M7 3H5a2 2 0 0 0-2 2v1a5 5 0 0 0 5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
    </svg>
  );
}

/* ================== 3D VIEWER ================== */
function BodyModel({ url }) {
  const group = useRef();
  const { scene } = useGLTF(url);
  useEffect(() => {
    scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.material = obj.material.clone();
        obj.material.color = new THREE.Color("#f1c9a9");
        obj.material.roughness = 0.9;
      }
      obj.userData.__pickName = obj.name || obj.type;
    });
  }, [scene]);
  return <primitive ref={group} object={scene} />;
}

function Hotspot({ position, label, region, onPick }) {
  const [hover, setHover] = useState(false);
  return (
    <group position={position}>
      <mesh
        onPointerOver={() => setHover(true)}
        onPointerOut={() => setHover(false)}
        onClick={() => onPick(region, label)}
      >
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshStandardMaterial
          color={hover ? "#06b6d4" : "#10b981"}
          transparent
          opacity={0.18}
        />
      </mesh>
      <Html center>
        <div className="text-[11px] px-2 py-1 rounded-full bg-white/95 border border-teal-100 shadow">
          {label}
        </div>
      </Html>
    </group>
  );
}

function BodyViewer({ sex, onPickRegion, onBack }) {
  const modelUrl = sex === "female" ? "/models/female_body.glb" : "/models/male_body.glb";
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button className="px-4 py-2 rounded-2xl border bg-white/80 hover:bg-white" onClick={onBack}>← Back</button>
        <div className="text-sm text-gray-500">Demo hotspots: Head, Chest, Lower Back, Knee</div>
      </div>
      <div className="w-full h-[70vh] rounded-2xl overflow-hidden border bg-white/60 backdrop-blur">
        <Canvas camera={{ position: [0, 1.6, 2.4], fov: 45 }}>
          <Suspense fallback={<Html center>Loading 3D model…</Html>}>
            <ambientLight intensity={1} />
            <directionalLight position={[5, 10, 5]} intensity={1.4} />
            <Environment preset="city" />
            <group position={[0, -1.2, 0]}>
              <BodyModel url={modelUrl} />
              <Hotspot position={[0, 1.65, 0.15]} label="Head" region="Head" onPick={onPickRegion} />
              <Hotspot position={[0, 1.15, 0.20]} label="Chest" region="Chest" onPick={onPickRegion} />
              <Hotspot position={[0, 0.95,-0.05]} label="Lower Back" region="Lower Back" onPick={onPickRegion} />
              <Hotspot position={[0, 0.35, 0.15]} label="Knee" region="Knee" onPick={onPickRegion} />
            </group>
            <OrbitControls enablePan={false} minDistance={1.6} maxDistance={4.2} />
          </Suspense>
        </Canvas>
      </div>
    </div>
  );
}

/* ================== REPORT EVALUATOR ================== */
const REF_RANGES = {
  hemoglobin: { unit: "g/dL", male: [13.5, 17.5], female: [12, 15.5] },
  wbc: { unit: "10^3/µL", any: [4.0, 11.0] },
  platelets: { unit: "10^3/µL", any: [150, 450] },
  glucose_fasting: { unit: "mg/dL", any: [70, 99] },
  hdl: { unit: "mg/dL", any: [40, 999] },
  ldl: { unit: "mg/dL", any: [0, 100] },
};
const normKey = (k="") => k.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(/,|;|\t/).map(normKey);
  return lines.slice(1).map((line) => {
    const cells = line.split(/,|;|\t/);
    const row = {};
    headers.forEach((h, i) => (row[h] = cells[i]));
    return row;
  });
}
function evaluateLabs(rows, sex = "any") {
  const findings = [];
  for (const row of rows) {
    const k = normKey(row.test || row.analyte || row.name || Object.keys(row)[0] || "");
    const valRaw = row.value ?? row.result ?? row[k] ?? null;
    const value = typeof valRaw === "string" ? parseFloat(valRaw.replace(/[^\d.-]/g, "")) : Number(valRaw);
    if (!Number.isFinite(value)) continue;
    const ref = REF_RANGES[k]; if (!ref) continue;
    const range = ref[sex] || ref.any; if (!range) continue;
    const [lo, hi] = range;
    let flag = "normal"; if (value < lo) flag="low"; else if (value > hi) flag="high";
    findings.push({ key:k, value, unit:ref.unit, lo, hi, flag });
  }
  return findings;
}
function ReportEvaluator() {
  const [sex, setSex] = useState("male");
  const [rows, setRows] = useState([]);
  const [findings, setFindings] = useState([]);
  const [error, setError] = useState("");
  function onFile(e) {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || "");
        let parsed = [];
        try { const j = JSON.parse(text); parsed = Array.isArray(j) ? j : [j]; }
        catch { parsed = parseCSV(text); }
        setRows(parsed);
        setFindings(evaluateLabs(parsed, sex));
        setError("");
      } catch { setError("Could not parse file. Use CSV/JSON with columns Test, Value."); }
    };
    reader.readAsText(file);
  }
  useEffect(() => { if (rows.length) setFindings(evaluateLabs(rows, sex)); /* eslint-disable-next-line */ }, [sex]);
  const anyAbnormal = findings.some((f) => f.flag !== "normal");
  return (
    <div className="space-y-4 bg-white/70 backdrop-blur border rounded-2xl p-5">
      <div className="flex items-center gap-2">
        <Stetho className="w-6 h-6 text-teal-600" />
        <div className="text-xl font-semibold">Report Evaluator</div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-gray-600">Reference:</span>
        <select className="border rounded-xl px-3 py-2" value={sex} onChange={(e) => setSex(e.target.value)}>
          <option value="male">Male</option>
          <option value="female">Female</option>
          <option value="any">Not specified</option>
        </select>
        <input type="file" accept=".csv,.json,.txt" onChange={onFile} className="border rounded-xl px-3 py-2" />
      </div>
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full border rounded-2xl overflow-hidden text-sm">
            <thead className="bg-teal-50 text-teal-800">
              <tr>
                <th className="p-2 text-left">Test</th>
                <th className="p-2 text-left">Value</th>
                <th className="p-2 text-left">Unit</th>
                <th className="p-2 text-left">Ref Low</th>
                <th className="p-2 text-left">Ref High</th>
                <th className="p-2 text-left">Flag</th>
              </tr>
            </thead>
            <tbody>
              {findings.map((f) => (
                <tr key={f.key} className={f.flag !== "normal" ? "bg-rose-50" : ""}>
                  <td className="p-2 font-medium">{f.key}</td>
                  <td className="p-2">{f.value}</td>
                  <td className="p-2">{f.unit}</td>
                  <td className="p-2">{f.lo}</td>
                  <td className="p-2">{f.hi}</td>
                  <td className="p-2 capitalize">{f.flag}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="rounded-2xl border p-4 bg-gradient-to-br from-emerald-50 to-sky-50">
        <div className="font-semibold mb-2">Summary</div>
        {!findings.length ? (
          <div className="text-sm text-gray-600">
            Upload a CSV/JSON report with columns like <em>Test, Value</em> (e.g., hemoglobin, 13.2)
          </div>
        ) : (
          <ul className="list-disc pl-5 text-sm space-y-1">
            {anyAbnormal ? (
              <>
                {findings.filter((f) => f.flag !== "normal").map((f) => (
                  <li key={f.key}>
                    {f.key}: {f.flag.toUpperCase()} ({f.value} {f.unit}; expected {f.lo}–{f.hi}). Please discuss with your clinician.
                  </li>
                ))}
                <li>If you have chest pain, severe breathlessness, confusion, fainting, or bleeding, seek urgent care.</li>
              </>
            ) : (
              <li>All mapped tests appear within reference ranges. Keep regular follow-ups.</li>
            )}
          </ul>
        )}
        {error && <div className="text-sm text-rose-600 mt-2">{error}</div>}
        <p className="text-xs text-gray-500 mt-3">Educational info only; not medical advice.</p>
      </div>
    </div>
  );
}

/* ================== MOCK AI PANEL ================== */
function SymptomPanel({ region, rawNodeName, onClose }) {
  const [symptoms, setSymptoms] = useState("");
  const [loading, setLoading] = useState(false);
  const [ai, setAi] = useState(null);
  const [error, setError] = useState("");

  async function askAI() {
    try {
      setLoading(true); setError(""); setAi(null);
      const res = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ region, symptoms }),
      });
      if (!res.ok) throw new Error("Server error");
      setAi(await res.json());
    } catch {
      setError("Could not get AI suggestions. Check your backend.");
    } finally {
      setLoading(false);
    }
  }

  const aiIssues = ai?.likely_issues || [];
  const aiDoctors = ai?.doctor_types || [];
  const aiTests  = ai?.suggested_tests || [];
  const aiCare   = ai?.self_care || [];
  const aiFlags  = ai?.red_flags || [];
  const aiUrgency = ai?.urgency;

  return (
    <div className="fixed right-4 top-4 w-[420px] max-h-[86vh] overflow-y-auto bg-white/95 backdrop-blur border shadow-2xl rounded-2xl p-4 z-50">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-gray-500">Selected area</div>
          <div className="text-lg font-semibold text-teal-700">{region}</div>
          {rawNodeName && <div className="text-xs text-gray-400">({rawNodeName})</div>}
        </div>
        <button className="px-3 py-1 border rounded-xl hover:bg-gray-50" onClick={onClose}>Close</button>
      </div>

      <div className="mt-3 space-y-2">
        <label className="text-sm text-gray-600">Describe your symptoms (optional)</label>
        <textarea
          className="w-full border rounded-xl p-2 text-sm bg-gray-900 text-gray-100"
          rows={3}
          placeholder="e.g., throbbing, one-sided headache, nausea, sensitivity to light"
          value={symptoms}
          onChange={e => setSymptoms(e.target.value)}
        />
        <button
          className="px-4 py-2 rounded-2xl border bg-gradient-to-r from-teal-600 to-sky-600 text-white disabled:opacity-60"
          disabled={loading}
          onClick={askAI}
        >
          {loading ? "Asking AI…" : "Ask AI for suggestions"}
        </button>
        {error && <div className="text-sm text-rose-600">{error}</div>}
      </div>

      {ai && (
        <div className="mt-4 space-y-4 text-sm">
          <div>
            <div className="font-semibold">AI triage</div>
            {aiUrgency && <div className="text-xs text-gray-600 mb-1">Urgency: <span className="capitalize">{aiUrgency}</span></div>}
          </div>
          <div>
            <div className="font-medium mb-1">Possible issues (not a diagnosis)</div>
            {aiIssues.length ? <ul className="list-disc pl-5 space-y-1">{aiIssues.map(x => <li key={x}>{x}</li>)}</ul> : <div className="text-gray-600">—</div>}
          </div>
          <div>
            <div className="font-medium mb-1">Self-care</div>
            {aiCare.length ? <ul className="list-disc pl-5 space-y-1">{aiCare.map(x => <li key={x}>{x}</li>)}</ul> : <div className="text-gray-600">—</div>}
          </div>
          <div>
            <div className="font-medium mb-1">When to get urgent help</div>
            {aiFlags.length ? <ul className="list-disc pl-5 space-y-1">{aiFlags.map(x => <li key={x}>{x}</li>)}</ul> : <div className="text-gray-600">—</div>}
          </div>
          <div>
            <div className="font-medium mb-1">Suggested tests</div>
            {aiTests.length ? <ul className="list-disc pl-5 space-y-1">{aiTests.map(x => <li key={x}>{x}</li>)}</ul> : <div className="text-gray-600">—</div>}
            <p className="text-[11px] text-gray-500 mt-1">Discuss tests with a clinician; do not self-order.</p>
          </div>
          <div>
            <div className="font-medium mb-1">Doctor types</div>
            {aiDoctors.length ? <ul className="list-disc pl-5 space-y-1">{aiDoctors.map(x => <li key={x}>{x}</li>)}</ul> : <div className="text-gray-600">—</div>}
          </div>
        </div>
      )}

      {!ai && (
        <p className="text-xs text-gray-500 mt-4">
          Educational info only. If you have severe symptoms (e.g., chest pain, difficulty breathing), seek emergency care.
        </p>
      )}
    </div>
  );
}

/* ================== MEDICINE + ADMIN (trimmed) ================== */
function MedicineOrder({ shops = [], onCreate, onSend }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [status, setStatus] = useState("");
  const [userCity, setUserCity] = useState("");

  function onFile(e) {
    const f = e.target.files?.[0]; if (!f) return;
    setFile(f); setPreview(URL.createObjectURL(f)); setStatus("");
  }
  function placeOrder() {
    if (!file) { setStatus("Please upload a prescription."); return; }
    if (!userCity) { setStatus("Please enter your city."); return; }
    if (!shops.length) { setStatus("No shops available (admin must add)."); return; }
    const id = onCreate({ userCity, fileMeta: { filename:file.name, size:file.size, type:file.type, url:preview } });
    onSend(id);
    setStatus("Order created and sent to the nearest shop.");
  }
  return (
    <div className="space-y-4 bg-white/70 backdrop-blur border rounded-2xl p-4">
      <div className="text-xl font-semibold">Order Medicines</div>
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-600">Your city:</span>
        <input className="border rounded-xl px-3 py-2" placeholder="e.g., Kolkata" value={userCity} onChange={e=>setUserCity(e.target.value)} />
      </div>
      <input type="file" accept="image/*,.pdf" onChange={onFile} className="border rounded-xl px-3 py-2" />
      {preview && (
        <div className="mt-2">
          <div className="text-sm text-gray-600">Prescription preview:</div>
          {!file?.type?.includes("pdf") ? <img src={preview} alt="preview" className="max-h-48 border rounded-xl mt-1" /> : <div className="text-xs">PDF uploaded</div>}
        </div>
      )}
      <button className="px-4 py-2 rounded-2xl border bg-teal-600 text-white" onClick={placeOrder}>Place Order</button>
      {status && <div className="text-sm mt-2">{status}</div>}
    </div>
  );
}
function MyOrders({ orders=[] }) {
  const mine = orders.slice(0,10);
  return (
    <div className="space-y-2 bg-white/70 backdrop-blur border rounded-2xl p-4">
      <div className="text-lg font-semibold">My Recent Orders</div>
      {!mine.length ? <div className="text-sm text-gray-600">No orders yet.</div> : (
        <ul className="space-y-2">
          {mine.map(o=> (
            <li key={o.id} className="border rounded-2xl p-2 bg-white/90">
              <div className="text-sm">Order <span className="font-mono">{o.id}</span> · <span className="capitalize">{o.status}</span></div>
              {o.assignedShopId && <div className="text-xs text-gray-600">Assigned shop: {o.assignedShopId}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
function ShopDashboard({ shops=[], orders=[], shopId, onRespond }) {
  const myShop = shops.find(s => s.id === shopId);
  const myOrders = orders.filter(o => o.assignedShopId === shopId && o.status === "pending_shop");
  if (!myShop) return <div className="text-sm text-rose-600">No such shop.</div>;
  return (
    <div className="space-y-4">
      <div className="text-xl font-semibold">Shop Dashboard – {myShop.name}</div>
      {!myOrders.length ? <div className="text-sm text-gray-600">No pending orders.</div> : (
        <ul className="space-y-3">
          {myOrders.map(o => (
            <li key={o.id} className="border rounded-2xl p-3 bg-white/80">
              <div className="text-sm">Order: <span className="font-mono">{o.id}</span></div>
              <div className="text-xs text-gray-600">User city: {o.userCity || "unknown"}</div>
              {o.fileMeta?.url && (
                <div className="mt-2">
                  <div className="text-xs text-gray-600">Prescription:</div>
                  {o.fileMeta.type?.includes("pdf") ? <div className="text-xs">PDF uploaded</div> : <img src={o.fileMeta.url} alt="rx" className="max-h-40 border rounded-xl mt-1" />}
                </div>
              )}
              <div className="flex gap-2 mt-2">
                <button className="px-3 py-1 border rounded-lg bg-emerald-600 text-white" onClick={()=>onRespond(o.id, myShop.id, "accept")}>Accept</button>
                <button className="px-3 py-1 border rounded-lg bg-rose-600 text-white" onClick={()=>onRespond(o.id, myShop.id, "reject")}>Reject</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-gray-500">Demo: separate Shop app later, with login per shop.</p>
    </div>
  );
}

/* ================== APP SHELL ================== */
export default function App() {
  const [tab, setTab] = useState("home");
  const [role, setRole] = useState("user");   // user | admin | shop
  const [sex, setSex] = useState(null);       // null | "male" | "female"
  const [pickedRegion, setPickedRegion] = useState(null);
  const [rawNodeName, setRawNodeName] = useState("");

  const [shops, setShops] = useState([
    { id: "s1", name: "City Pharmacy", address: "1 Main Rd", city: "Kolkata", phone: "033-4xxxx" },
    { id: "s2", name: "HealthPlus Chemist", address: "22 Market St", city: "Delhi",   phone: "011-2xxxx" },
  ]);
  const [orders, setOrders] = useState(() => {
    try { return JSON.parse(localStorage.getItem("medbody_orders") || "[]"); } catch { return []; }
  });
  useEffect(()=>{ localStorage.setItem("medbody_orders", JSON.stringify(orders)); }, [orders]);

  function handlePick(region, name) { setPickedRegion(region); setRawNodeName(name || ""); }

  // 🔒 Close the symptom panel whenever tab/role/sex changes
  useEffect(() => {
    setPickedRegion(null);
    setRawNodeName("");
  }, [tab, role, sex]);

  function createOrder({ userCity, fileMeta }) {
    const id = `o_${Date.now()}`;
    const order = { id, userCity, fileMeta, status:"created", assignedShopId:null, triedShopIds:[], history:[{at:Date.now(), action:"created"}] };
    setOrders(prev => [order, ...prev]);
    return id;
  }
  function assignToNextShop(order) {
    const sameCity = shops.filter(s => s.city && s.city.toLowerCase() === (order.userCity||"").toLowerCase());
    const pool = [...sameCity, ...shops].filter(s => !order.triedShopIds.includes(s.id));
    if (pool.length === 0) return null;
    return pool[0];
  }
  function sendOrderToShop(orderId) {
    setOrders(prev => prev.map(o => {
      if (o.id !== orderId) return o;
      const nextShop = assignToNextShop(o);
      if (!nextShop) return { ...o, status:"unfulfilled", history:[...o.history, {at:Date.now(), action:"no_shop_available"}] };
      return { ...o, status:"pending_shop", assignedShopId: nextShop.id, triedShopIds:[...o.triedShopIds, nextShop.id], history:[...o.history, {at:Date.now(), action:"sent_to_shop", shopId: nextShop.id}] };
    }));
  }
  function shopRespond(orderId, shopId, decision) {
    setOrders(prev => prev.map(o => {
      if (o.id !== orderId || o.assignedShopId !== shopId) return o;
      if (decision === "accept") return { ...o, status:"accepted", history:[...o.history, {at:Date.now(), action:"accepted", shopId}] };
      const afterReject = { ...o, status:"rejected", history:[...o.history, {at:Date.now(), action:"rejected", shopId}] };
      const nextShop = assignToNextShop(afterReject);
      if (!nextShop) return { ...afterReject, status:"unfulfilled", history:[...afterReject.history, {at:Date.now(), action:"no_shop_available"}] };
      return { ...afterReject, status:"pending_shop", assignedShopId: nextShop.id, triedShopIds:[...afterReject.triedShopIds, nextShop.id], history:[...afterReject.history, {at:Date.now(), action:"sent_to_shop", shopId: nextShop.id}] };
    }));
  }

  const [shopLoginId, setShopLoginId] = useState(shops[0]?.id || "");
  useEffect(()=>{ if(!shopLoginId && shops[0]) setShopLoginId(shops[0].id); }, [shops, shopLoginId]);

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-emerald-50 via-white to-sky-50 text-gray-900">
      <div className="w-full h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500" />
      <header className="w-full px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-500 text-white shadow">
            <Stetho className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl md:text-3xl font-extrabold tracking-tight text-teal-700">MedBody</div>
            <div className="text-[11px] text-gray-500">Tap, learn & prepare for care — responsibly.</div>
          </div>
        </div>
        <nav className="flex flex-wrap gap-2">
          {[
            { key: "home", label: "Home" },
            { key: "reports", label: "Report Evaluator" },
            { key: "meds", label: "Order Medicines" },
            { key: "admin", label: "Admin" },
          ].map((item) => (
            <button
              key={item.key}
              className={`px-4 py-2 rounded-2xl text-sm font-medium transition ${
                tab === item.key ? "bg-gradient-to-r from-emerald-500 to-sky-500 text-white shadow" : "bg-white hover:bg-emerald-50 border"
              }`}
              onClick={() => setTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-500">Role</label>
          <select className="border rounded-xl px-2 py-1 text-sm bg-white/80" value={role} onChange={(e)=>setRole(e.target.value)}>
            <option value="user">User</option>
            <option value="admin">Admin</option>
            <option value="shop">Shop Owner</option>
          </select>
          {role === 'shop' && (
            <select className="border rounded-xl px-2 py-1 text-sm bg-white/80" value={shopLoginId} onChange={(e)=>setShopLoginId(e.target.value)}>
              {shops.map(s=> <option key={s.id} value={s.id}>{s.name} ({s.city})</option>)}
            </select>
          )}
        </div>
      </header>

      {/* HERO */}
      <section className="relative mx-6 mt-3 overflow-hidden rounded-3xl border bg-white/70 backdrop-blur">
        <svg className="absolute inset-0 opacity-20" viewBox="0 0 1200 300" preserveAspectRatio="none">
          <defs><linearGradient id="ecg" x1="0" x2="1"><stop offset="0%" stopColor="#10b981" /><stop offset="100%" stopColor="#0ea5e9" /></linearGradient></defs>
          <polyline fill="none" stroke="url(#ecg)" strokeWidth="3" points="0,150 100,150 160,60 220,240 280,150 360,150 420,80 480,230 540,150 620,150 680,60 740,240 800,150 880,150 940,70 1000,230 1060,150 1140,150 1200,150"/>
        </svg>
        <div className="relative grid md:grid-cols-2 gap-6 p-8">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-100 px-3 py-1 text-xs text-emerald-700">
              <Stetho className="w-4 h-4" /> Smart, educational guidance
            </div>
            <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-teal-700">Your body, visualised. Your next step, clarified.</h2>
            <p className="text-sm text-gray-600 max-w-prose">
              Explore a 3D body, describe symptoms, and get suggestions for self-care, possible tests, and the type of doctor to consult. Upload reports for quick, educational insights.
            </p>
          </div>
          <div className="flex items-center justify-center">
            <div className="rounded-2xl border bg-white/80 px-5 py-4 shadow-sm text-sm text-gray-700">
              <div className="font-semibold text-teal-700 mb-1">Quick tips</div>
              <ul className="list-disc pl-4 space-y-1">
                <li>Use <b>Home</b> → pick a body → tap hotspots.</li>
                <li>Use <b>Report Evaluator</b> to parse simple CSV/JSON labs.</li>
                <li><b>Order Medicines</b> lets you upload a prescription to local shops.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <main className="w-full px-6 py-6 space-y-6">
        {/* HOME */}
        {tab === "home" && (
          <div className="space-y-6">
            {!sex ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-6 rounded-2xl border bg-white/80 hover:shadow-md transition">
                  <h3 className="text-xl font-bold text-emerald-700 mb-2">Male body (3D)</h3>
                  <p className="text-sm text-gray-600 mb-3">Tap a body area to see suggestions, tests, and doctor types.</p>
                  <button className="px-4 py-2 rounded-2xl border bg-gradient-to-r from-emerald-500 to-sky-500 text-white" onClick={() => setSex("male")}>Open 3D viewer</button>
                </div>
                <div className="p-6 rounded-2xl border bg-white/80 hover:shadow-md transition">
                  <h3 className="text-xl font-bold text-emerald-700 mb-2">Female body (3D)</h3>
                  <p className="text-sm text-gray-600 mb-3">Tap a body area to see suggestions, tests, and doctor types.</p>
                  <button className="px-4 py-2 rounded-2xl border bg-gradient-to-r from-emerald-500 to-sky-500 text-white" onClick={() => setSex("female")}>Open 3D viewer</button>
                </div>
              </div>
            ) : (
              <BodyViewer
                sex={sex}
                onPickRegion={(r,n)=>{ setPickedRegion(r); setRawNodeName(n||""); }}
                onBack={() => { setSex(null); setPickedRegion(null); setRawNodeName(""); }}
              />
            )}

            <div className="rounded-2xl border p-4 bg-white/75">
              <div className="font-semibold mb-1">Important safety note</div>
              <p className="text-sm text-gray-700">This app provides general, educational information only. It does not diagnose or treat medical conditions. If you experience severe or worrying symptoms (e.g., chest pain, difficulty breathing, sudden weakness), seek emergency care immediately.</p>
            </div>
          </div>
        )}

        {/* REPORTS */}
        {tab === "reports" && <ReportEvaluator />}

        {/* MEDICINES */}
        {tab === "meds" && role === 'user' && (
          <div className="grid md:grid-cols-2 gap-6">
            <MedicineOrder shops={shops} onCreate={createOrder} onSend={(id)=>sendOrderToShop(id)} />
            <MyOrders orders={orders} />
          </div>
        )}
        {tab === "meds" && role === 'shop' && (
          <ShopDashboard shops={shops} orders={orders} shopId={shopLoginId} onRespond={(...args)=>shopRespond(...args)} />
        )}

        {/* ADMIN placeholder */}
        {tab === "admin" && role === "admin" && (
          <div className="p-6 rounded-2xl border bg-white/80">
            <h3 className="text-lg font-bold text-sky-700 mb-2">Admin</h3>
            <p className="text-gray-600 text-sm">Admin management UI can be added back here (doctors, diagnostics, shops).</p>
          </div>
        )}
      </main>

      <footer className="w-full px-6 py-4 text-xs text-gray-500">
        © {new Date().getFullYear()} <span className="font-semibold text-teal-700">MedBody</span> (MVP). Educational use only.
      </footer>

      {pickedRegion && role === 'user' && (
        <SymptomPanel region={pickedRegion} rawNodeName={rawNodeName} onClose={() => setPickedRegion(null)} />
      )}
    </div>
  );
}