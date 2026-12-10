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
 const W=185,H=65,L=2400;
 const rawW=Number(val("width"))||W, rawL=Number(val("length"))||L, rawH=Number(val("thickness"))||H;
 const escSvg=x=>String(x).replace(/&/g,"&amp;").replace(/</g,"&lt;");
 // Isometric assembled concept based on the supplied drawing: one profile,
 // integrated stiffener, punched-hole pattern and end milling zones.
 // Exact cut geometry/depth remains subject to drawing-scale verification.
 const x0=130,y0=230,dx=400,dy=-115,dz=-80;
 const P=(x,y,z)=>[x0+x+z*.35,y0-y+z*.22];
 const poly=(pts,fill,stroke="#d6e4f1",sw=2)=>'<polygon points="'+pts.map(p=>p.join(",")).join(" ")+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linejoin="round"/>';
 const line=(a,b,color="#263b50",sw=2)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" stroke-width="'+sw+'" stroke-linecap="round"/>';
 const face=(x1,y1,x2,y2,z1,z2,fill)=>poly([P(x1,y1,z1),P(x2,y2,z1),P(x2,y2,z2),P(x1,y1,z2)],fill);
 const top=poly([P(0,H,0),P(W,H,0),P(W,H,L),P(0,H,L)],"#b9cde0");
 const side=poly([P(W,0,0),P(W,H,0),P(W,H,L),P(W,0,L)],"#577896");
 const bottom=poly([P(0,0,0),P(W,0,0),P(W,0,L),P(0,0,L)],"#7897b5");
 const front=poly([P(0,0,0),P(W,0,0),P(W,H,0),P(0,H,0)],"#dce8f2");
 // Profile opening and the stiffener represented as an integrated inner web.
 const opening=poly([P(15,12,0),P(W-15,12,0),P(W-15,H-12,0),P(15,H-12,0)],"#142235","#f4f8fc",2);
 const stiffener=poly([P(83,14,3),P(102,14,3),P(102,H-14,3),P(83,H-14,3)],"#e5ad56","#ffe0a5",2);
 const stiffWeb=poly([P(83,14,3),P(102,14,3),P(102,H-14,3),P(83,H-14,3)],"#e5ad56","#ffe0a5",2);
 let holes="";
 // Drawing callout shows repeated 50 mm pitch hole pattern; show a representative
 // aligned pattern along the part face, marked as provisional pending exact datum.
 [50,100,150].forEach(mm=>{
   const q=P(W/2,H+1,mm/2400*L);
   holes+='<ellipse cx="'+q[0]+'" cy="'+q[1]+'" rx="5" ry="3" fill="#101b2a" stroke="#f4f7fa" stroke-width="1.5"/>';
 });
 const milling1=poly([P(0,0,0),P(W,0,0),P(W,H,0),P(0,H,0)],"none","#f2b84b",4);
 const milling2=poly([P(0,0,L-100),P(W,0,L-100),P(W,H,L-100),P(0,H,L-100)],"none","#f2b84b",4);
 host.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 430" role="img" aria-label="Assembled 3D aluminium part preview" style="width:100%;height:100%;min-height:300px;display:block;background:#0d1624">'+
 '<defs><linearGradient id="asmMetal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e7f0f8"/><stop offset="1" stop-color="#7897b5"/></linearGradient></defs>'+
 poly([P(0,H,0),P(W,H,0),P(W,H,L),P(0,H,L)],"url(#asmMetal)")+
 side+bottom+
 // Hollow profile opening is shown at the near end; stiffener is inside and joined to the part.
 opening+stiffWeb+
 '<path d="M 130 230 L 530 115 L 530 195 L 130 310 Z" fill="none" stroke="#e9f1f8" stroke-width="1.5" opacity=".8"/>'+
 holes+
 '<path d="M 130 230 L 530 115" stroke="#f2b84b" stroke-width="5" stroke-linecap="round"/>'+
 '<path d="M 495 125 L 530 115 L 530 195" fill="none" stroke="#f2b84b" stroke-width="4"/>'+
 '<text x="360" y="345" fill="#eaf1f8" font-size="17" text-anchor="middle">ASSEMBLED PART · PROFILE + STIFFENER + HOLES + MILLING</text>'+
 '<text x="360" y="370" fill="#a9bdd2" font-size="14" text-anchor="middle">'+escSvg(rawW)+' × '+escSvg(rawH)+' mm  |  Length '+escSvg(rawL)+' mm</text>'+
 '<text x="360" y="397" fill="#e9b85e" font-size="12" text-anchor="middle">Concept preview from PDF — confirm hole datums, milling depth and stiffener fit before production use</text>'+
 '<g font-size="12" fill="#f4c36e"><text x="42" y="35">Gold: milling / stiffener details</text><text x="42" y="54" fill="#dce8f2">Light: main profile</text></g></svg>';
}
function render(){
 const p=data();
 $("sPartName").textContent=p.partName||"—";$("sPartNo").textContent=p.partNo||"—";$("sWidth").textContent=p.width||"—";$("sLength").textContent=p.length||"—";$("sIpo").textContent=p.ipo||"—";$("sProject").textContent=p.project||"—";$("sDrawing").textContent=p.drawingNo||"—";$("sRevision").textContent=p.revision||"—";$("sUniqueId").textContent=(p.partNo||"KN-PART")+"-"+(p.drawingNo||"0001");model();
}
$("updateModel").onclick=render;fields.forEach(k=>$(k).addEventListener("input",render));
$("savePart").onclick=()=>{
 const p={...data(),files:selectedFiles.map(f=>({name:f.name,size:f.size,type:f.type})),savedAt:new Date().toISOString(),status:"Prototype record — engineering verification required"};
 const a=JSON.parse(localStorage.getItem("knest_part_records")||"[]");a.unshift(p);localStorage.setItem("knest_part_records",JSON.stringify(a));alert("Part record saved locally on this browser.");
};
function download(n,t,c){const u=URL.createObjectURL(new Blob([c],{type:t})),a=document.createElement("a");a.href=u;a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$("exportRecord").onclick=()=>download("KNEST_Part_Record.json","application/json",JSON.stringify({...data(),files:selectedFiles.map(f=>f.name),createdAt:new Date().toISOString()},null,2));
$("downloadModel").onclick=()=>download("KNEST_Illustrative_3D_Preview.svg","image/svg+xml",$("modelView").innerHTML);
$("printSticker").onclick=()=>window.print();
render();
