const $=id=>document.getElementById(id);
let selectedFiles=[], fileUrls=[];
const fields=["partName","partNo","width","length","thickness","ipo","project","drawingNo","revision","unit"];
function val(id){return $(id).value.trim()}
function data(){return Object.fromEntries(fields.map(k=>[k,val(k)]))}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function setFileStatus(label,kind,detail=""){
  $("fileStatus").innerHTML='<span class="file-status '+kind+'">'+esc(label)+'</span> '+esc(detail);
}
function clearPreviews(){
  fileUrls.forEach(URL.revokeObjectURL); fileUrls=[];
  $("sourcePreview").innerHTML="<span>Drawing preview will appear here.</span>";
  $("fileAnalysis").textContent="";
}
// Local KNESTFX-style barcode-to-drawing index. Drawing files remain on this device.
const DRAWING_DB="knestDrawingIndex", DRAWING_STORE="barcodeDrawings";
function openDrawingDb(){return new Promise((resolve,reject)=>{if(!("indexedDB" in window)){reject(new Error("Local file storage is not supported."));return;}const req=indexedDB.open(DRAWING_DB,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(DRAWING_STORE))req.result.createObjectStore(DRAWING_STORE,{keyPath:"barcode"});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function saveDrawingBarcodeLink(){
 const barcode=(val("drawingMapBarcode")||val("stickerBarcode")).trim();
 const file=selectedFiles.find(f=>/\\.(pdf|png|jpe?g)$/i.test(f.name));
 if(!barcode){$("drawingMapStatus").textContent="Barcode enter ya scan karein.";return;}
 if(!file){$("drawingMapStatus").textContent="Pehle Drawing Input mein PDF/JPG/PNG select karein.";return;}
 try{const db=await openDrawingDb();await new Promise((resolve,reject)=>{const tx=db.transaction(DRAWING_STORE,"readwrite");tx.objectStore(DRAWING_STORE).put({barcode,name:file.name,type:file.type||"application/pdf",blob:file});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();$("drawingMapStatus").textContent="Saved: "+barcode+" → "+file.name;}catch(e){$("drawingMapStatus").textContent="Save failed: "+e.message;}
}
async function openDrawingForBarcode(barcode){
 const code=String(barcode||"").trim();if(!code)return false;
 $("drawingMapBarcode").value=code;
 try{const db=await openDrawingDb();const item=await new Promise((resolve,reject)=>{const tx=db.transaction(DRAWING_STORE,"readonly");const req=tx.objectStore(DRAWING_STORE).get(code);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});db.close();
 if(!item){$("drawingMapStatus").textContent="Barcode "+code+" ke liye drawing link nahi mila. Drawing upload karke Save Drawing Link karein.";return false;}
 const url=URL.createObjectURL(item.blob);fileUrls.push(url);
 if((item.type||"").includes("pdf")||/\\.pdf$/i.test(item.name))await showPdfDrawing(await item.blob.arrayBuffer(),url);else $("sourcePreview").innerHTML='<img alt="Drawing linked to barcode" src="'+url+'">';
 $("drawingMapStatus").textContent="Drawing opened: "+item.name+" (Barcode "+code+")";return true;
 }catch(e){$("drawingMapStatus").textContent="Drawing open nahi hui: "+e.message;return false;}
}

const SMART_DRAWING_INDEX="knestSmartDrawingIndexV1";
function smartNorm(v){return String(v||"").trim().toUpperCase().replace(/\\s+/g,"");}
function smartFields(){
 return {
  year:val("searchYear"), project:val("searchProject"), partName:val("searchPartName"),
  sSize:val("searchSSize"), length:val("searchLength"), partNumber:val("searchPartNumber")
 };
}
function captureSmartFields(){
 const code=val("stickerPartCode").toUpperCase();
 const raw=val("stickerRaw").toUpperCase();
 const project=val("stickerProject")||((raw.match(/\\bS\\d{2}[A-Z0-9-]+\\b/)||[])[0]||"");
 const year=(project.match(/^S\\d{2}/)||[])[0]||"";
 const partName=val("partName")||((code.match(/\\d+\\s*[-_]\\s*([A-Z]+)/)||[])[1]||"");
 const sSize=val("stickerOtherCode").match(/S\\s*[=:-]\\s*(\\d+)/i)?.[1]||((raw.match(/\\bS\\s*[=:-]\\s*(\\d+)/i)||[])[1]||"");
 const length=val("length")||((code.match(/[-_]\\s*\\{?(\\d{2,4})\\}?\\s*$/)||[])[1]||"");
 const partNumber=val("partNo")||((raw.match(/\\b\\d{4,8}\\b/)||[])[0]||"");
 return {year,project,partName,sSize,length,partNumber};
}
async function saveDrawingBarcodeLink(){
 const barcode=(val("drawingMapBarcode")||val("stickerBarcode")).trim();
 const file=selectedFiles.find(f=>/\\.(pdf|png|jpe?g)$/i.test(f.name));
 if(!barcode){$("drawingMapStatus").textContent="Barcode enter ya scan karein.";return;}
 if(!file){$("drawingMapStatus").textContent="Pehle Drawing Input mein PDF/JPG/PNG select karein.";return;}
 try{
  const db=await openDrawingDb();
  await new Promise((resolve,reject)=>{const tx=db.transaction(DRAWING_STORE,"readwrite");tx.objectStore(DRAWING_STORE).put({barcode,name:file.name,type:file.type||"application/pdf",blob:file});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
  db.close();
  const index=JSON.parse(localStorage.getItem(SMART_DRAWING_INDEX)||"[]").filter(x=>x.barcode!==barcode);
  index.unshift({barcode,name:file.name,...captureSmartFields(),savedAt:new Date().toISOString()});
  localStorage.setItem(SMART_DRAWING_INDEX,JSON.stringify(index));
  $("drawingMapStatus").textContent="Saved locally: "+barcode+" → "+file.name;
  $("smartDrawingStatus").textContent="Drawing metadata saved on this browser.";
 }catch(e){$("drawingMapStatus").textContent="Save failed: "+e.message;}
}
function fillSmartSearchFromSticker(){
 const d=captureSmartFields();
 $("searchYear").value=d.year;$("searchProject").value=d.project;$("searchPartName").value=d.partName;
 $("searchSSize").value=d.sSize;$("searchLength").value=d.length;$("searchPartNumber").value=d.partNumber;
 $("smartDrawingStatus").textContent="Sticker details filled. Press Search Drawings.";
}
async function searchSmartDrawings(){
 const q=smartFields(), keys=Object.keys(q).filter(k=>q[k]);
 if(!keys.length){$("smartDrawingStatus").textContent="कम से कम एक search field भरें.";return;}
 const rows=JSON.parse(localStorage.getItem(SMART_DRAWING_INDEX)||"[]");
 const matches=rows.filter(row=>keys.every(k=>smartNorm(row[k])===smartNorm(q[k])));
 const host=$("smartDrawingResults");host.innerHTML="";
 if(!matches.length){$("smartDrawingStatus").textContent="कोई matching locally linked drawing नहीं मिली. पहले PDF चुनकर barcode के साथ Save Drawing Link करें. KNESTFS live server/API अभी connected नहीं है.";return;}
 $("smartDrawingStatus").textContent=matches.length+" matching local drawing(s) found.";
 matches.forEach(row=>{
  const item=document.createElement("div");item.style.cssText="padding:10px;margin:8px 0;border:1px solid #45536a;border-radius:6px";
  const detail=[row.year,row.project,row.partName,"S="+row.sSize,"L="+row.length,"Part "+row.partNumber].filter(Boolean).join(" · ");
  const title=document.createElement("b");title.textContent=row.name+" — "+detail;
  const open=document.createElement("button");open.type="button";open.className="secondary";open.textContent="Open Drawing";open.style.marginLeft="8px";
  open.addEventListener("click",()=>openDrawingForBarcode(row.barcode));
  item.append(title,open);host.append(item);
 });
}
$("smartDrawingFind")?.addEventListener("click",searchSmartDrawings);
$("smartDrawingUseSticker")?.addEventListener("click",fillSmartSearchFromSticker);

$("saveDrawingMap")?.addEventListener("click",saveDrawingBarcodeLink);
$("findDrawingMap")?.addEventListener("click",()=>openDrawingForBarcode(val("drawingMapBarcode")||val("stickerBarcode")));
$("drawingMapBarcode")?.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();openDrawingForBarcode(val("drawingMapBarcode"));}});
let drawingQrStream=null, drawingQrReader=null;
async function scanDrawingQrNow(){
 const status=$("drawingQrStatus"),button=$("scanDrawingQr");
 button.disabled=true;
 status.textContent="Camera permission maang rahe hain…";
 let video=$("drawingQrVideo");
 if(!video){video=document.createElement("video");video.id="drawingQrVideo";video.playsInline=true;video.setAttribute("playsinline","");video.muted=true;video.autoplay=true;video.style.cssText="display:block;width:100%;max-width:420px;min-height:220px;object-fit:cover;background:#000;margin-top:10px;border-radius:10px";status.after(video);}
 video.style.display="block";
 const finish=async(raw)=>{
  if(!raw)return;
  if(drawingQrStream){drawingQrStream.getTracks().forEach(t=>t.stop());drawingQrStream=null;}
  if(drawingQrReader){try{drawingQrReader.reset();}catch(e){}drawingQrReader=null;}
  video.pause();video.srcObject=null;video.style.display="none";button.disabled=false;
  const digits=String(raw).trim().match(/\d{6,}/g)||[];
  const code=digits.sort((a,b)=>b.length-a.length)[0]||String(raw).trim();
  status.textContent="Scan complete: "+code+" — drawing lookup…";
  $("drawingMapBarcode").value=code;
  await openDrawingForBarcode(code);
 };
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw new Error("Camera API unavailable. Chrome browser mein HTTPS link kholen.");
  drawingQrStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
  video.srcObject=drawingQrStream;await video.play();
  status.textContent="Camera ON — sticker ka QR/barcode camera ke saamne rakhein.";
  if("BarcodeDetector" in window){
   const formats=await BarcodeDetector.getSupportedFormats();
   const wanted=["qr_code","code_128","code_39","ean_13","ean_8","itf","upc_a","upc_e"];
   const supported=wanted.filter(x=>formats.includes(x));
   if(supported.length){
    const detector=new BarcodeDetector({formats:supported});
    const tick=async()=>{if(!drawingQrStream)return;try{const found=await detector.detect(video);if(found.length){await finish(found[0].rawValue);return;}}catch(e){}if(drawingQrStream)requestAnimationFrame(tick);};
    requestAnimationFrame(tick);return;
   }
  }
  status.textContent="Camera ON — compatible scanner load ho raha hai…";
  if(!window.ZXingBrowser){
   await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src="https://unpkg.com/@zxing/browser@0.1.5/umd/index.min.js";s.onload=resolve;s.onerror=()=>reject(new Error("Scanner library load nahi hui. Internet connection check karein."));document.head.appendChild(s);});
  }
  if(!window.ZXingBrowser?.BrowserMultiFormatReader)throw new Error("Is browser mein QR scanner start nahi ho paya. Chrome update karke try karein.");
  drawingQrReader=new ZXingBrowser.BrowserMultiFormatReader();
  drawingQrReader.decodeFromVideoElement(video,(result,err)=>{if(result)finish(result.getText());});
 }catch(e){
  if(drawingQrStream){drawingQrStream.getTracks().forEach(t=>t.stop());drawingQrStream=null;}
  video.pause();video.srcObject=null;video.style.display="none";button.disabled=false;
  status.textContent="Scanner start nahi hua: "+e.message+" Camera permission allow karein aur HTTPS par Chrome mein kholen.";
 }
}
$("scanDrawingQr")?.addEventListener("click",scanDrawingQrNow);
function dxfEntities(text){
  const lines=text.split(/\r?\n/), pairs=[];
  for(let i=0;i+1<lines.length;i+=2) pairs.push([lines[i].trim(),lines[i+1].trim()]);
  const start=pairs.findIndex((p,i)=>p[0]==="2"&&p[1]==="ENTITIES");
  if(start<0) return [];
  const out=[]; let current=null;
  for(let i=start+1;i<pairs.length;i++){
    const [code,value]=pairs[i];
    if(code==="0"){
      if(current) out.push(current);
      if(value==="ENDSEC") break;
      current={type:value,values:[]};
    } else if(current) current.values.push([code,value]);
  }
  if(current) out.push(current);
  return out;
}
function dxfDrawingSvg(entities){
  const shapes=[]; let coords=[];
  const get=(e,code)=>e.values.filter(v=>v[0]===String(code)).map(v=>Number(v[1]));
  const fmt=n=>Number(n.toFixed(3));
  for(const e of entities){
    if(e.type==="LINE"){
      const x=get(e,10)[0],y=get(e,20)[0],x2=get(e,11)[0],y2=get(e,21)[0];
      if([x,y,x2,y2].every(Number.isFinite)){shapes.push({kind:"line",pts:[[x,y],[x2,y2]]});coords.push([x,y],[x2,y2]);}
    } else if(e.type==="LWPOLYLINE"){
      const xs=get(e,10),ys=get(e,20),pts=xs.map((x,i)=>[x,ys[i]]).filter(p=>p.every(Number.isFinite));
      if(pts.length>1){shapes.push({kind:"poly",pts,closed:(get(e,70)[0]||0)&1});coords.push(...pts);}
    } else if(e.type==="CIRCLE"){
      const x=get(e,10)[0],y=get(e,20)[0],r=get(e,40)[0];
      if([x,y,r].every(Number.isFinite)&&r>0){shapes.push({kind:"circle",x,y,r});coords.push([x-r,y-r],[x+r,y+r]);}
    } else if(e.type==="ARC"){
      const x=get(e,10)[0],y=get(e,20)[0],r=get(e,40)[0],a=get(e,50)[0],b=get(e,51)[0];
      if([x,y,r,a,b].every(Number.isFinite)&&r>0){
        let sweep=(b-a+360)%360;if(!sweep)sweep=360;
        const pts=[];for(let k=0;k<=Math.max(8,Math.ceil(sweep/8));k++){const t=(a+sweep*k/Math.max(8,Math.ceil(sweep/8)))*Math.PI/180;pts.push([x+r*Math.cos(t),y+r*Math.sin(t)]);}
        shapes.push({kind:"poly",pts,closed:false});coords.push(...pts);
      }
    }
  }
  if(!shapes.length)return '<div><b>DXF file opened</b><p>No supported 2D LINE, LWPOLYLINE, CIRCLE or ARC entities were found to draw.</p></div>';
  const xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const w=Math.max(maxX-minX,1),h=Math.max(maxY-minY,1),pad=Math.max(w,h)*.06,viewW=w+2*pad,viewH=h+2*pad;
  const X=x=>fmt(x-minX+pad),Y=y=>fmt(maxY-y+pad);
  const markup=shapes.map(s=>{
    if(s.kind==="line")return '<line x1="'+X(s.pts[0][0])+'" y1="'+Y(s.pts[0][1])+'" x2="'+X(s.pts[1][0])+'" y2="'+Y(s.pts[1][1])+'"/>';
    if(s.kind==="circle")return '<circle cx="'+X(s.x)+'" cy="'+Y(s.y)+'" r="'+fmt(s.r)+'"/>';
    return '<polyline '+(s.closed?'points="'+s.pts.concat([s.pts[0]]).map(p=>X(p[0])+","+Y(p[1])).join(" ")+'"':'points="'+s.pts.map(p=>X(p[0])+","+Y(p[1])).join(" ")+'"')+'/>';
  }).join("");
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+fmt(viewW)+' '+fmt(viewH)+'" style="width:100%;height:auto;max-height:390px" role="img" aria-label="DXF 2D drawing preview"><g fill="none" stroke="#9fc7ff" stroke-width="'+fmt(Math.max(viewW,viewH)*.002)+'" vector-effect="non-scaling-stroke">'+markup+'</g></svg><p>DXF 2D preview — supported entities only. Not a 3D model.</p>';
}
let pdfJsPromise=null;
function loadPdfJs(){
 if(window.pdfjsLib)return Promise.resolve(window.pdfjsLib);
 if(!pdfJsPromise)pdfJsPromise=new Promise((resolve,reject)=>{
  const s=document.createElement("script");
  s.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  s.onload=()=>{if(window.pdfjsLib){window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";resolve(window.pdfjsLib)}else reject(new Error("PDF viewer library did not initialize"))};
  s.onerror=()=>reject(new Error("PDF viewer library could not load. Check internet connection and retry."));
  document.head.appendChild(s);
 });
 return pdfJsPromise;
}
async function showPdfDrawing(bytes,url){
 const box=$("sourcePreview");
 box.innerHTML='<div id="pdfCanvasWrap" style="width:100%;text-align:center"><span>Reading PDF drawing…</span></div><div class="preview-actions"><a href="'+url+'" target="_blank" rel="noopener">Open PDF separately</a><a href="'+url+'" download="drawing.pdf">Download PDF</a></div>';
 try{
  const pdfjs=await loadPdfJs();
  const pdf=await pdfjs.getDocument({data:new Uint8Array(bytes)}).promise;
  const wrap=$("pdfCanvasWrap");
  wrap.innerHTML="";
  for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){
   const page=await pdf.getPage(pageNo);
   const base=page.getViewport({scale:1});
   const available=Math.max(280,(box.clientWidth||window.innerWidth)-28);
   const scale=Math.min(2.5,available/base.width);
   const viewport=page.getViewport({scale});
   const pageBox=document.createElement("section");
   pageBox.style.cssText="width:100%;margin:0 auto 18px;padding:8px;background:#fff;box-sizing:border-box;border-radius:4px";
   const canvas=document.createElement("canvas");
   const ctx=canvas.getContext("2d",{alpha:false});
   const dpr=Math.min(window.devicePixelRatio||1,2);
   canvas.width=Math.ceil(viewport.width*dpr);
   canvas.height=Math.ceil(viewport.height*dpr);
   canvas.style.cssText="display:block;width:100%;height:auto;background:#fff";
   canvas.setAttribute("aria-label","PDF drawing page "+pageNo);
   pageBox.appendChild(canvas);
   wrap.appendChild(pageBox);
   await page.render({canvasContext:ctx,viewport, transform:dpr===1?null:[dpr,0,0,dpr,0,0]}).promise;
   const note=document.createElement("div");
   note.style.cssText="color:#555;font:12px Arial,sans-serif;text-align:center;padding:5px";
   note.textContent="Page "+pageNo+" of "+pdf.numPages;
   pageBox.appendChild(note);
  }
 }catch(err){
  const wrap=$("pdfCanvasWrap");
  if(wrap)wrap.innerHTML='<p style="color:#ffb0a8">In-page PDF preview is unavailable on this browser.</p><button type="button" class="primary" id="openPdfDrawing">Open Drawing</button><p>Tap “Open Drawing” to open the original PDF in the phone PDF viewer.</p>';
  const openBtn=$("openPdfDrawing");
  if(openBtn)openBtn.onclick=()=>{const w=window.open(url,"_blank");if(!w)window.location.href=url;};
 }
}
async function inspectFile(file,index){
  setFileStatus("READING","warn","Reading "+file.name+" locally…");
  const ext=file.name.split(".").pop().toLowerCase();
  const bytes=await file.arrayBuffer();
  const head=new Uint8Array(bytes.slice(0,16));
  const isPdf=String.fromCharCode(...head.slice(0,5))==="%PDF-";
  const isImage=file.type.startsWith("image/") || ["jpg","jpeg","png"].includes(ext);
  const isDxf=ext==="dxf";
  if(isPdf && ext==="pdf"){
    const url=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));fileUrls.push(url);
    if(index===0) await showPdfDrawing(bytes,url);
    return {name:file.name,status:"READY",detail:"PDF file read locally. First-page drawing preview is rendered in the workspace; dimensions are not auto-extracted."};
  }
  if(isImage){
    const mime=file.type || (ext==="png"?"image/png":"image/jpeg");
    const url=URL.createObjectURL(new Blob([bytes],{type:mime}));fileUrls.push(url);
    if(index===0) $("sourcePreview").innerHTML='<img alt="Selected drawing image preview" src="'+url+'">';
    return {name:file.name,status:"READY",detail:"Image file read successfully. OCR/dimension recognition is not enabled."};
  }
  if(isDxf){
    const textData=new TextDecoder().decode(bytes);
    if(!textData.includes("SECTION") || !textData.includes("ENTITIES")) return {name:file.name,status:"ERROR",detail:"This file does not look like a readable ASCII DXF. Binary DXF is not supported by this prototype."};
    const entities=dxfEntities(textData);
    const counts={};entities.forEach(e=>counts[e.type]=(counts[e.type]||0)+1);
    const total=Object.values(counts).reduce((a,b)=>a+b,0);
    $("fileAnalysis").textContent="DXF drawing read: "+total+" entity records. "+Object.entries(counts).map(([k,v])=>k+": "+v).join(" · ");
    if(index===0) $("sourcePreview").innerHTML=dxfDrawingSvg(entities);
    return {name:file.name,status:"READY",detail:"ASCII DXF read. A 2D preview is shown for LINE, LWPOLYLINE, CIRCLE and ARC entities. No 3D reconstruction."};
  }
  if(ext==="dwg") return {name:file.name,status:"UNSUPPORTED",detail:"DWG requires a licensed CAD reader or conversion to DXF. File was selected but not parsed."};
  if(ext==="pdf") return {name:file.name,status:"ERROR",detail:"PDF extension found, but the file signature is invalid or unreadable."};
  return {name:file.name,status:"UNSUPPORTED",detail:"This format is not supported for local preview/analysis."};
}
$("drawingFiles").onchange=async e=>{
  selectedFiles=[...e.target.files];clearPreviews();
  $("fileList").textContent=selectedFiles.length?selectedFiles.map(f=>f.name+" ("+Math.max(1,Math.round(f.size/1024))+" KB)").join(" · "):"No files selected.";
  if(!selectedFiles.length){setFileStatus("WAITING","warn");return}
  setFileStatus("SELECTED","warn",selectedFiles.length+" file(s) selected. Checking file contents…");
  const results=[];
  for(let i=0;i<selectedFiles.length;i++){
    try{results.push(await inspectFile(selectedFiles[i],i))}
    catch(err){results.push({name:selectedFiles[i].name,status:"ERROR",detail:"Could not read file: "+err.message})}
  }
  const ready=results.filter(x=>x.status==="READY").length, bad=results.length-ready;
  setFileStatus(bad?"CHECK COMPLETE":"READY",bad?"warn":"ok",ready+" readable, "+bad+" need attention. Local browser only; no server upload.");
  $("fileAnalysis").innerHTML=results.map(x=>'<p><b>'+esc(x.status)+' — '+esc(x.name)+'</b><br>'+esc(x.detail)+'</p>').join("");
};
function model(){
 const host=$("modelView");
 const width=Number(val("width"))||300, length=Number(val("length"))||2400, height=Number(val("thickness"))||50;
 const escSvg=x=>String(x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 // Isometric tray/panel-style engineering preview, matching the supplied KNEST reference image.
 const ox=95,oy=285,sx=440,sy=235,depth=34;
 const P=(u,v,z=0)=>[ox+u*sx+v*sy,oy-u*depth+v*depth-z];
 const pts=a=>a.map(q=>q.map(n=>n.toFixed(1)).join(",")).join(" ");
 const pg=(a,fill,stroke="#333",sw=1.6)=>'<polygon points="'+pts(a)+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linejoin="round"/>';
 const ln=(a,b,stroke="#333",sw=1.5)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linecap="round"/>';
 const top=[P(0,0,0),P(1,0,0),P(1,1,0),P(0,1,0)];
 const base=pg(top,"#e6e8eb","#333",2);
 const side1=pg([P(0,1,0),P(1,1,0),P(1,1,depth),P(0,1,depth)],"#b9bdc2");
 const side2=pg([P(1,0,0),P(1,1,0),P(1,1,depth),P(1,0,depth)],"#c7cbd0");
 const rimTop=pg([P(0,0,0),P(1,0,0),P(1,.08,0),P(0,.08,0)],"#d9dde1");
 const rimLeft=pg([P(0,0,0),P(.035,0,0),P(.035,1,0),P(0,1,0)],"#d0d4d8");
 const rimRight=pg([P(.965,0,0),P(1,0,0),P(1,1,0),P(.965,1,0)],"#c4c9ce");
 const rimBack=pg([P(0,.92,0),P(1,.92,0),P(1,1,0),P(0,1,0)],"#c6cbd0");
 let ribs="";
 [.22,.42,.62,.82].forEach(v=>{
   ribs+=pg([P(.04,v-.018,2),P(.96,v-.018,2),P(.96,v+.018,2),P(.04,v+.018,2)],"#aeb4bb","#555",1.2);
   ribs+=ln(P(.04,v,3),P(.96,v,3),"#f8f9fa",1);
 });
 let holes="";
 // Perimeter punched-hole rows, represented as small dark circles along the flange faces.
 for(let i=0;i<13;i++){
   const u=.055+i*.074;
   const q=P(u,1,depth*.48);
   holes+='<ellipse cx="'+q[0].toFixed(1)+'" cy="'+q[1].toFixed(1)+'" rx="3.8" ry="2.8" fill="#30343a" stroke="#f5f5f5" stroke-width="1"/>';
   const r=P(1,u,depth*.48);
   holes+='<ellipse cx="'+r[0].toFixed(1)+'" cy="'+r[1].toFixed(1)+'" rx="3.8" ry="2.8" fill="#30343a" stroke="#f5f5f5" stroke-width="1"/>';
 }
 for(let i=0;i<6;i++){
   const v=.08+i*.16, q=P(0,v,depth*.48);
   holes+='<ellipse cx="'+q[0].toFixed(1)+'" cy="'+q[1].toFixed(1)+'" rx="3.2" ry="2.4" fill="#30343a" stroke="#f5f5f5" stroke-width="1"/>';
 }
 const labels='<g font-family="Arial,sans-serif" fill="#555" font-size="12"><text x="360" y="395" text-anchor="middle">ISOMETRIC PANEL VIEW · PERIMETER FLANGES · CROSS STIFFENERS · PUNCHED HOLES</text><text x="360" y="414" text-anchor="middle">'+escSvg(width)+' × '+escSvg(length)+' × '+escSvg(height)+' mm (entered part dimensions)</text></g>';
 host.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 440" role="img" aria-label="Isometric aluminium formwork panel with perimeter flanges, punched holes and cross stiffeners" style="width:100%;height:100%;min-height:300px;display:block;background:#fff">'+
 base+side1+side2+rimTop+rimLeft+rimRight+rimBack+ribs+holes+
 '<g fill="none" stroke="#333" stroke-width="1.6"><path d="M '+P(0,0,0).join(" ")+' L '+P(1,0,0).join(" ")+' L '+P(1,1,0).join(" ")+' L '+P(0,1,0).join(" ")+' Z"/></g>'+
 labels+'</svg>';
}
function parseStickerPartCode(){
 const code=val("stickerPartCode");
 if(!code)return;
 const cleaned=code.toUpperCase().replace(/[–—]/g,"-");
 const widthMatch=cleaned.match(/^\s*\{?\s*(\d{1,4})\s*\}?\s*-/);
 const lengthMatches=[...cleaned.matchAll(/(?:^|[-{}\s])\{?\s*(\d{1,4})\s*\}?(?=$|[-}\s])/g)];
 if(widthMatch)$("width").value=widthMatch[1];
 // Last numeric segment is the part length; S=2500 / S-2500 is deliberately excluded.
 const validLengths=lengthMatches.map(m=>m[1]).filter((n,i)=>!(i>0&&/S\s*[=-]\s*\d+/i.test(cleaned.slice(Math.max(0,m.index-8),m.index+12))));
 if(validLengths.length)$("length").value=validLengths[validLengths.length-1];
 const tokens=cleaned.replace(/[{}()]/g," ").split(/[-_\s]+/).filter(Boolean);
 const name=tokens.find((x,i)=>i>0&&/[A-Z]/.test(x)&&!/^S=?\d+$/i.test(x)&&!/^\d+$/.test(x));
 if(name)$("partName").value=name;
 $("partNo").value=code;
}
function parseStickerOcrText(text){
 const raw=String(text||"").replace(/\r/g,"\n");
 $("stickerRaw").value=raw.trim();
 const flat=raw.toUpperCase().replace(/[–—]/g,"-").replace(/\s+/g," ");
 const labelled=(label,pattern)=>{const m=flat.match(new RegExp(label+"\\s*[:#=-]?\\s*("+pattern+")","i"));return m?.[1]||""};
 let ipo=labelled("IPO","\\d{4}");
 if(!ipo){const m=flat.match(/\bIPO\s*[:#=-]?\s*(\d{4})\b/i);ipo=m?.[1]||"";}
 if(ipo)$("stickerIpo").value=ipo;
 let project=labelled("PROJECT(?:\\s*(?:NO|NUMBER))?","S\\d{2}[A-Z0-9]{4,}(?:-\\d+)?");
 if(!project){const m=flat.match(/\bS\d{2}[A-Z0-9]{4,}(?:-\d+)?\b/);project=m?.[0]||"";}
 if(project)$("stickerProject").value=project;
 let floor=flat.match(/\b\d{1,2}(?:ST|ND|RD|TH)[- ]?FL\b/)?.[0]||"";
 if(floor){floor=floor.replace(/\s+/g,"-");$("stickerFloor").value=floor;}
 let location=labelled("(?:LOCATION|LOC)","[A-Z0-9-]+");
 if(!location){const m=flat.match(/\b(?:\d{1,2}(?:ST|ND|RD|TH)[- ]?FL)\s+(P\d+|UT\d+)\b/);location=m?.[1]||"";}
 if(location)$("stickerLocation").value=location;
 const duplicate=flat.match(/\bDUP(?:LICATE)?\s*[:#-]?\s*\d+\b/)?.[0]||"";
 if(duplicate)$("stickerDuplicate").value=duplicate;
 const other=flat.match(/\(\s*S\s*[=-]\s*\d+\s*\)|\bRK\s*\d+\b/)?.[0]||"";
 if(other)$("stickerOtherCode").value=other.replace(/[()\s]/g,"");
 // Part-code rule: width first, name immediately after it, last 1–4 digit numeric segment is length.
 const codeLine=raw.split("\n").map(x=>x.trim()).find(x=>/\{?\d{1,4}\}?\s*[-–]\s*[A-Z]/i.test(x)&&/\d{1,4}\}?\s*$/.test(x));
 if(codeLine){
  $("stickerPartCode").value=codeLine.replace(/[–—]/g,"-");
  parseStickerPartCode();
 }
 render();
}
async function readStickerText(canvas){
 if(!window.Tesseract){$("scanStatus").textContent="Barcode scan हुआ, लेकिन OCR library load नहीं हुई। Printed fields manually भरें।";return;}
 $("scanStatus").textContent="Barcode मिला। अब sticker का printed text पढ़ रहे हैं…";
 try{
  const result=await Tesseract.recognize(canvas,"eng");
  parseStickerOcrText(result.data.text||"");
  $("scanStatus").textContent="Barcode और sticker text scan पूरा। सभी fields जाँचकर confirm करें।";
 }catch(err){$("scanStatus").textContent="Barcode scan हुआ; printed text OCR नहीं पढ़ पाया। रोशनी/focus सुधारकर फिर scan करें या fields manually भरें.";}
}
function stickerData(){
 return {
  partCode:val("stickerPartCode"), barcode:val("stickerBarcode"), ipo:val("stickerIpo"),
  project:val("stickerProject"), floor:val("stickerFloor"), location:val("stickerLocation"),
  duplicate:val("stickerDuplicate"), otherCode:val("stickerOtherCode"), raw:val("stickerRaw")
 };
}
function updateFullReport(){
 const p=data(),st=stickerData(),get=id=>$(id)?.value?.trim()||"—";
 const put=(id,v)=>{const el=$(id);if(el)el.textContent=v||"—";};
 const date=get("reportDate")==="—"?new Date().toLocaleDateString("en-IN"):get("reportDate");
 const values={rReportNo:get("reportNo"),rDate:date,rRevision:p.revision,rProject:st.project||p.project,rUnit:p.unit,rFloor:st.floor,rLocation:st.location,rPartCode:st.partCode||p.partNo,rPartName:p.partName,rWidth:p.width,rLength:p.length,rThickness:p.thickness,rIpo:st.ipo||p.ipo,rBarcode:st.barcode,rDrawing:p.drawingNo,rDuplicate:st.duplicate,rOtherCode:st.otherCode,rStatus:get("partStatus"),rRemarks:get("reportRemarks"),rPrepared:get("preparedBy"),rChecked:get("checkedBy"),rApproved:get("approvedBy"),rBarcodeText:st.barcode};
 Object.entries(values).forEach(([id,v])=>put(id,v));
 const drawing=$("rDrawingPreview"),source=$("sourcePreview");
 if(drawing){
  const canvas=source?.querySelector("canvas"),img=source?.querySelector("img"),svg=source?.querySelector("svg");
  if(canvas){const c=document.createElement("canvas");c.width=canvas.width;c.height=canvas.height;c.getContext("2d").drawImage(canvas,0,0);drawing.replaceChildren(c);}
  else if(img){const copy=img.cloneNode();drawing.replaceChildren(copy);}
  else if(svg){drawing.innerHTML=svg.outerHTML;}
  else drawing.textContent="Upload PDF drawing to include preview.";
 }
 const modelBox=$("rModelPreview");if(modelBox)modelBox.innerHTML=$("modelView")?.innerHTML||"3D preview not available.";
 const barcode=st.barcode||"";
 const svg=$("reportBarcode");if(svg){svg.innerHTML="";if(barcode&&window.JsBarcode){try{JsBarcode(svg,barcode,{format:"CODE128",displayValue:false,margin:2,height:48});}catch(e){svg.outerHTML='<span>Barcode format not supported</span>';}}else svg.outerHTML='<span>Barcode not entered</span>';}
 const qr=$("reportQr");if(qr){qr.innerHTML="";if(barcode&&window.QRCode){new QRCode(qr,{text:barcode,width:110,height:110});}else qr.textContent=barcode?"QR library unavailable":"Barcode required for QR";}
}
function render(){
 const p=data(), st=stickerData();
 const put=(id,v)=>{const el=$(id);if(el)el.textContent=v||"—";};
 put("sPartName",p.partName);put("sPartNo",p.partNo);put("sWidth",p.width);put("sLength",p.length);
 put("sIpo",st.ipo||p.ipo);put("sProject",st.project||p.project);put("sDrawing",p.drawingNo);put("sRevision",p.revision);
 put("sUniqueId",st.barcode||p.partNo||"—");
 const report=$("stickerReport");
 if(report) report.innerHTML='<div style="display:flex;justify-content:space-between"><b>KNEST</b><b>ALUMINIUM FORMWORK</b></div><hr>'+
 '<h2>'+esc(st.partCode||p.partName||p.partNo||"PART DETAILS")+'</h2>'+
 '<p><b>Width:</b> '+esc(p.width||"—")+' mm &nbsp; <b>Part Name:</b> '+esc(p.partName||"—")+'</p>'+
 '<p><b>Length:</b> '+esc(p.length||"—")+' mm &nbsp; <b>Thickness/Height:</b> '+esc(p.thickness||"—")+' mm</p>'+
 '<p><b>IPO:</b> '+esc(st.ipo||p.ipo||"—")+'</p>'+
 '<p><b>Barcode (bottom):</b> '+esc(st.barcode||"—")+'</p>'+
 '<p><b>Project:</b> '+esc(st.project||p.project||"—")+'</p>'+
 '<p><b>Floor:</b> '+esc(st.floor||"—")+' &nbsp; <b>Location:</b> '+esc(st.location||"—")+'</p>'+
 '<p><b>Other code:</b> '+esc(st.otherCode||"—")+' &nbsp; <b>Duplicate:</b> '+esc(st.duplicate||"—")+'</p>'+
 '<p><b>Drawing:</b> '+esc(p.drawingNo||"—")+' &nbsp; <b>Revision:</b> '+esc(p.revision||"—")+'</p>'+
 '<hr><p><b>Scanned / entered text:</b><br>'+esc(st.raw||"—")+'</p>'+
 '<p style="font-size:11px;color:#555">Report generated: '+new Date().toLocaleString()+'</p>';
 model();
 updateFullReport();
}

$("updateModel").onclick=render;fields.forEach(k=>$(k).addEventListener("input",render));
$("savePart").onclick=()=>{
 const p={...data(),sticker:stickerData(),report:{reportNo:val("reportNo"),preparedBy:val("preparedBy"),checkedBy:val("checkedBy"),approvedBy:val("approvedBy"),reportDate:val("reportDate"),partStatus:val("partStatus"),remarks:val("reportRemarks")},files:selectedFiles.map(f=>({name:f.name,size:f.size,type:f.type})),savedAt:new Date().toISOString(),status:"Prototype record — engineering verification required"};
 const a=JSON.parse(localStorage.getItem("knest_part_records")||"[]");a.unshift(p);localStorage.setItem("knest_part_records",JSON.stringify(a));alert("Part record saved locally on this browser.");
};
let stickerStream=null, scanActive=false;
function stopStickerCamera(){
 scanActive=false;
 if(stickerStream){stickerStream.getTracks().forEach(t=>t.stop());stickerStream=null;}
 const v=$("stickerVideo");if(v){v.pause();v.srcObject=null;v.style.display="none";}
}
function applyDecodedSticker(value,format){
 const raw=String(value||"").trim();
 const exact=raw.match(/^\d{6,}$/)?.[0];
 const candidates=raw.match(/\d{6,}/g)||[];
 const barcode=exact||candidates.sort((a,b)=>b.length-a.length)[0]||"";
 if(barcode){
  $("stickerBarcode").value=barcode;
  $("unitLookupBarcode").value=barcode;
  $("drawingMapBarcode").value=barcode;
  if(typeof renderUnitHistory==="function")renderUnitHistory();
  $("scanStatus").textContent="Barcode detected: "+barcode+". Linked drawing खोज रहे हैं…";
  render();
  openDrawingForBarcode(barcode);
 }else{
  $("drawingMapBarcode").value=raw;
  $("scanStatus").textContent="QR/Text मिला, लेकिन इसमें 6 या अधिक अंकों का barcode नहीं मिला: "+raw+". Sticker पर छपा barcode number manually डालें।";
  render();
 }
}
$("startStickerScan").onclick=async()=>{
 try{
  if(!("BarcodeDetector" in window)){ $("scanStatus").textContent="इस browser में camera barcode/QR scanning supported नहीं है। Sticker details नीचे manually भरें या phone camera से QR scan करके text paste करें.";return; }
  const formats=await BarcodeDetector.getSupportedFormats();
  const wanted=["qr_code","code_128","code_39","ean_13","ean_8","itf","upc_a","upc_e"];
  const detector=new BarcodeDetector({formats:wanted.filter(x=>formats.includes(x))});
  stickerStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
  const video=$("stickerVideo");video.srcObject=stickerStream;video.style.display="block";await video.play();scanActive=true;
  $("scanStatus").textContent="Sticker camera चालू है। QR / Barcode को frame में रखें।";
  const tick=async()=>{
   if(!scanActive)return;
   try{const codes=await detector.detect(video);if(codes.length){
    const canvas=document.createElement("canvas");canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    canvas.getContext("2d").drawImage(video,0,0,canvas.width,canvas.height);
    const picked=codes.find(c=>/^\\d{6,}$/.test(String(c.rawValue||"").trim()))||codes.find(c=>/\\d{6,}/.test(String(c.rawValue||"")))||codes[0]; applyDecodedSticker(picked.rawValue,picked.format);stopStickerCamera();
    await readStickerText(canvas);return;
   }}catch(e){}
   requestAnimationFrame(tick);
  };requestAnimationFrame(tick);
 }catch(e){$("scanStatus").textContent="Camera start नहीं हुआ: "+e.message+". Camera permission दें या sticker details manually भरें.";}
};
$("stopStickerScan").onclick=stopStickerCamera;
$("stickerPartCode").addEventListener("input",()=>{parseStickerPartCode();render()});
["stickerBarcode","stickerIpo","stickerProject","stickerFloor","stickerLocation","stickerDuplicate","stickerOtherCode","stickerRaw"].forEach(id=>$(id).addEventListener("input",render));
["reportNo","preparedBy","checkedBy","approvedBy","reportDate","partStatus","reportRemarks"].forEach(id=>$(id).addEventListener("input",updateFullReport));
$("partStatus").addEventListener("change",updateFullReport);



const demoLoginButton=$("enterBarcodeDemo");
if(demoLoginButton)demoLoginButton.addEventListener("click",()=>{
  const user=val("barcodeDemoUser");
  if(!user){$("barcodeDemoStatus").textContent="Demo देखने के लिए कोई भी test User ID लिखें। असली company password न डालें।";return;}
  $("barcodeDemoLogin").hidden=true;
  $("barcodeHistoryWorkspace").hidden=false;
  $("barcodeDemoStatus").textContent="Demo mode active — company login authenticate नहीं हुआ।";
  $("unitLookupStatus").textContent="Demo data: sample barcode 39021833 try करें।";
});
$("barcodeDemoLogout")?.addEventListener("click",()=>{
  $("barcodeHistoryWorkspace").hidden=true;
  $("barcodeDemoLogin").hidden=false;
  $("barcodeDemoPassword").value="";
});

const sampleBarcodeHistory={
 "39021833":[
  {no:1,date:"05-12-26",voucher:"SP261205",ipo:"4455",block:"3RD-FL P2",user:"skyline",unit:"BCUT"},
  {no:2,date:"05-12-26",voucher:"SP261205",ipo:"4455",block:"3RD-FL P2",user:"skyline",unit:"BDISP"},
  {no:3,date:"05-12-26",voucher:"SP261205",ipo:"4455",block:"3RD-FL P2",user:"omkar",unit:"CINSP"},
  {no:4,date:"05-12-26",voucher:"SP261205",ipo:"4455",block:"3RD-FL P2",user:"omkar",unit:"EPACK"},
  {no:5,date:"02-12-26",voucher:"I12853",ipo:"4455",block:"3RD-FL P2",user:"planning",unit:"ASTOR"}
 ]
};
let activeUnitHistory=[];
function renderUnitHistory(){
 const barcode=val("unitLookupBarcode");
 const body=$("unitHistoryTable")?.querySelector("tbody");
 const status=$("unitLookupStatus");
 if(!barcode){if(status)status.textContent="Barcode number enter करें।";return;}
 const rows=sampleBarcodeHistory[barcode]||[];
 activeUnitHistory=rows;
 if(body)body.innerHTML=rows.length?rows.map(r=>"<tr>"+[r.no,r.date,r.voucher,r.ipo,r.block,r.user,r.unit].map(x=>"<td>"+esc(x)+"</td>").join("")+"</tr>").join(""):'<tr><td colspan="7">इस Barcode का sample record उपलब्ध नहीं है। Live KNEST API अभी connect नहीं है।</td></tr>';
 if(status)status.textContent=rows.length?"5 records loaded from the screenshots you provided. Sample/reference data — not live server data.":"No local sample found. Live KNEST API connection is not configured.";
 const report=$("rUnitHistory");
 if(report)report.innerHTML=rows.length?'<table><thead><tr><th>S No.</th><th>Date</th><th>Voucher No.</th><th>IPO</th><th>Block</th><th>User</th><th>Unit</th></tr></thead><tbody>'+rows.map(r=>"<tr>"+[r.no,r.date,r.voucher,r.ipo,r.block,r.user,r.unit].map(x=>"<td>"+esc(x)+"</td>").join("")+"</tr>").join("")+'</tbody></table>':"No barcode history loaded.";
 if(rows.length){
  if($("stickerBarcode"))$("stickerBarcode").value=barcode;
  if($("stickerIpo"))$("stickerIpo").value=rows[0].ipo;
  if($("stickerFloor"))$("stickerFloor").value=rows[0].block.split(" ")[0];
  if($("stickerLocation"))$("stickerLocation").value=rows[0].block.split(" ").slice(1).join(" ");
  if($("ipo"))$("ipo").value=rows[0].ipo;
  if(typeof render==="function")render();
 }
}
function syncBarcodeToHistory(){
 const v=String($("stickerBarcode")?.value||"").trim();
 if($("unitLookupBarcode"))$("unitLookupBarcode").value=v;
}
$("stickerBarcode")?.addEventListener("input",syncBarcodeToHistory);
$("stickerBarcode")?.addEventListener("change",()=>{syncBarcodeToHistory();renderUnitHistory();});
$("showUnitHistory")?.addEventListener("click",renderUnitHistory);
$("unitLookupBarcode")?.addEventListener("input",()=>{const v=$("unitLookupBarcode").value.trim();if($("stickerBarcode"))$("stickerBarcode").value=v;});
$("unitLookupBarcode")?.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();renderUnitHistory();}});


function download(n,t,c){const u=URL.createObjectURL(new Blob([c],{type:t})),a=document.createElement("a");a.href=u;a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$("exportRecord").onclick=()=>download("KNEST_Part_Record.json","application/json",JSON.stringify({...data(),sticker:stickerData(),report:{reportNo:val("reportNo"),preparedBy:val("preparedBy"),checkedBy:val("checkedBy"),approvedBy:val("approvedBy"),reportDate:val("reportDate"),partStatus:val("partStatus"),remarks:val("reportRemarks")},files:selectedFiles.map(f=>f.name),createdAt:new Date().toISOString()},null,2));
$("downloadModel").onclick=()=>download("KNEST_Illustrative_3D_Preview.svg","image/svg+xml",$("modelView").innerHTML);
$("printSticker").onclick=()=>window.print();
render();
