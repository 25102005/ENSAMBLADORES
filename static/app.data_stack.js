(function(global){
  const isSel = x => typeof x === "string";
  const mountOf = m => isSel(m) ? document.querySelector(m) : m;

  const RE = {
    comment: /\s*;.*$/,
    label: /^[A-Za-z_]\w*/,
    decl: /^\s*([A-Za-z_]\w*)\s+(db|dw|dd|byte|word|dword)\s+(.+)$/i,
    values: /^\s*(\?|\(?\s*dup\s*\(\s*\?\s*\)\s*\)?|[-+]?([0-9]+|[0-9a-fA-F]+h))(\s*,\s*([-+]?([0-9]+|[0-9a-fA-F]+h)|\?))*\s*$/i,
    stackDot: /^\s*\.stack\s+([0-9]+)\s*$/i,
    stackSeg: /^\s*stack\s+segment\b/i,
    endSeg: /^\s*ends?\b/i,
    dataDot: /^\s*\.data\b/i,
    dataSeg: /^\s*data\s+segment\b/i,
    codeSeg: /^\s*\.code\b|^\s*code\s+segment\b/i
  };

  const sizeOf = dir => ({db:1, byte:1, dw:2, word:2, dd:4, dword:4}[dir.toLowerCase()] || null);

  function cleanup(line){ return line.replace(RE.comment, "").trim(); }
  function normalizeHex(v){
    if (!v) return v;
    const t = v.trim();
    if (t === "?" || /dup\s*\(\s*\?\s*\)/i.test(t)) return t;
    let m = t.match(/^([+-]?)([0-9A-F]+)h$/i);
    if (m){ return (m[1]||"") + "0x" + m[2]; }
    if (/^[+-]?[0-9]+$/.test(t)) return t;
    return t;
  }
  function splitCSV(val){ return val.split(",").map(s => s.trim()).filter(Boolean); }

  function analyzeDataAndStack(text, mount){
    const root = mountOf(mount);
    if (!root) throw new Error("Mount element not found");

    const lines = text.split(/\r?\n/);
    const results = [];
    const symbols = [];
    const declNames = new Set();

    let inData = false;
    let inStack = false;

    for (let i=0;i<lines.length;i++){
      const raw = lines[i];
      const line = cleanup(raw);
      if (!line) continue;

      if (RE.dataDot.test(line) || RE.dataSeg.test(line)){ inData = true; inStack = false; results.push({line: raw, ok:true, msg:"Inicio de .data"}); continue; }
      if (RE.stackDot.test(line) || RE.stackSeg.test(line)){ inStack = true; inData = false; }
      if (RE.endSeg.test(line)){ results.push({line: raw, ok:true, msg:"Fin de segmento"}); inData = false; inStack=false; continue; }
      if (RE.codeSeg.test(line)){ inData=false; inStack=false; }

      if (inData){
        const m = line.match(RE.decl);
        if (!m){ results.push({line: raw, ok:false, msg:"Declaración inválida en .data"}); continue; }
        const [, name, dir, rhs] = m;
        if (declNames.has(name)){ results.push({line: raw, ok:false, msg:`Símbolo repetido: ${name}`}); continue; }
        const okVals = RE.values.test(rhs);
        if (!okVals){ results.push({line: raw, ok:false, msg:"Valores inválidos"}); continue; }

        declNames.add(name);
        results.push({line: raw, ok:true, msg:"Correcta"});
        const vals = splitCSV(rhs).map(normalizeHex).join(",");
        symbols.push({name, tipo:"variable", valor: vals, tam:(dir.toUpperCase().replace("DB","BYTE").replace("DW","WORD").replace("DD","DWORD"))});
        continue;
      }

      if (inStack){
        const md = raw.match(RE.stackDot);
        if (md){
          const sz = parseInt(md[1],10);
          const ok = Number.isFinite(sz) && sz>0;
          results.push({line: raw, ok, msg: ok?"Correcta": "Tamaño inválido"});
          if (ok) symbols.push({name:"STACK", tipo:"segmento", valor: String(sz), tam:"BYTES"});
          continue;
        }
        if (/dup\s*\(\s*\?\s*\)/i.test(line) && /(db|dw|dd)\s+[0-9]+\s+dup\s*\(\s*\?\s*\)/i.test(line)){
          results.push({line: raw, ok:true, msg:"Reserva con DUP(?)"});
          const mm = line.match(/(db|dw|dd)\s+([0-9]+)\s+dup/i);
          if (mm){
            const dir = mm[1]; const count = parseInt(mm[2],10);
            const total = count * (sizeOf(dir) || 1);
            symbols.push({name:"STACK", tipo:"segmento", valor: `${count} DUP(?)`, tam:`~${total} BYTES`});
          }
          continue;
        }
        results.push({line: raw, ok:true, msg:"En .stack"});
        continue;
      }
      if (/^\s*\.data|^\s*\.stack|segment|ends/i.test(line)){ results.push({line: raw, ok:true, msg:"Marcador"}); }
    }

    root.innerHTML = "";
    const h = (lvl,txt)=>{ const e=document.createElement("h"+lvl); e.textContent=txt; return e; };
    const table = (headers, rows) => {
      const t = document.createElement("table"); t.className="table table-striped table-sm";
      const thead = document.createElement("thead"); const trh = document.createElement("tr");
      headers.forEach(hd=>{ const th=document.createElement("th"); th.textContent=hd; trh.appendChild(th); });
      thead.appendChild(trh); t.appendChild(thead);
      const tb = document.createElement("tbody");
      rows.forEach(r=>{ const tr=document.createElement("tr"); r.forEach(c=>{ const td=document.createElement("td"); td.textContent=c; tr.appendChild(td); }); tb.appendChild(tr); });
      t.appendChild(tb); return t;
    };

    const analRows = results.map(r=>[r.line.trim()||"(vacía)", r.ok?"Correcta":"Incorrecta"]);
    root.appendChild(h(2,"Análisis (data y pila)"));
    root.appendChild(table(["Línea","Verificación"], analRows));

    root.appendChild(h(2,"Tabla de Símbolos"));
    const symRows = symbols.map(s=>[s.name, s.tipo, s.valor, s.tam]);
    root.appendChild(table(["Símbolo","Tipo","Valor","Tamaño"], symRows));
    return {results, symbols};
  }

  global.analyzeDataAndStack = analyzeDataAndStack;
})(window);
