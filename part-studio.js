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
let threeRenderer=null,threeScene=null,threeCamera=null,threeControls=null,threeFrame=0;
function model(){
 const host=$("modelView");
 if(!window.THREE){host.innerHTML='<p style="padding:20px">3D library loading… Please check internet connection.</p>';return}
 if(threeFrame)cancelAnimationFrame(threeFrame);
 const THREE=window.THREE;
 const width=185,height=65,length=2400,wall=2.4;
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x0d1624);
 const camera=new THREE.PerspectiveCamera(38,1,1,12000);
 camera.position.set(2100,1550,2450);
 camera.lookAt(0,0,0);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
 renderer.setSize(Math.max(260,host.clientWidth),Math.max(260,host.clientHeight||300));
 renderer.outputEncoding=THREE.sRGBEncoding;
 host.innerHTML="";host.appendChild(renderer.domElement);
 renderer.domElement.style.cssText="width:100%;height:100%;display:block;touch-action:pan-y";
 const controls=window.THREE.OrbitControls?new THREE.OrbitControls(camera,renderer.domElement):null;
 if(controls){controls.enableDamping=true;controls.target.set(0,0,0);controls.minDistance=300;controls.maxDistance=7000}
 scene.add(new THREE.HemisphereLight(0xddeaff,0x27364c,1.5));
 const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(900,1300,1700);scene.add(light);
 const metal=new THREE.MeshStandardMaterial({color:0x9bb6d2,metalness:.72,roughness:.28});
 const dark=new THREE.MeshStandardMaterial({color:0x101a28,metalness:.25,roughness:.65});
 const section=new THREE.Shape();
 section.moveTo(-width/2,-height/2);section.lineTo(width/2,-height/2);section.lineTo(width/2,height/2);section.lineTo(-width/2,height/2);section.closePath();
 const innerW=width-2*wall,innerH=height-2*wall;
 const hollow=new THREE.Path();
 hollow.moveTo(-innerW/2,-innerH/2);hollow.lineTo(-innerW/2,innerH/2);hollow.lineTo(innerW/2,innerH/2);hollow.lineTo(innerW/2,-innerH/2);hollow.closePath();
 section.holes.push(hollow);
 const beamGeo=new THREE.ExtrudeGeometry(section,{depth:length,bevelEnabled:false,curveSegments:24});
 beamGeo.translate(0,0,-length/2);
 const beam=new THREE.Mesh(beamGeo,metal);scene.add(beam);
 // Dark inset lines indicate the hollow profile opening at both ends.
 const endMat=new THREE.MeshStandardMaterial({color:0x26384d,metalness:.4,roughness:.5});
 function endRing(z){
  const g=new THREE.Group();
  const pieces=[
   [width,wall,length?1:1,0,height/2-wall/2],
   [width,wall,1,0,-height/2+wall/2],
   [wall,innerH,1,-width/2+wall/2,0],
   [wall,innerH,1,width/2-wall/2,0]
  ];
  pieces.forEach(p=>{const m=new THREE.Mesh(new THREE.BoxGeometry(p[0],p[1],p[2]),endMat);m.position.set(p[3],p[4],0);g.add(m)});
  g.position.z=z;scene.add(g);
 }
 endRing(-length/2-.6);endRing(length/2+.6);
 // Hole pattern shown in the drawing: three nominal 50 mm pitch marks at each end.
 // The drawing view does not fully specify hole diameter/depth, so these are visual markers only.
 const holeMat=new THREE.MeshStandardMaterial({color:0x172536,metalness:.2,roughness:.8});
 function holeMark(x,z,r=7){
  const disk=new THREE.Mesh(new THREE.CylinderGeometry(r,r,1.5,32),holeMat);
  disk.rotation.z=Math.PI/2;disk.position.set(x,height/2+.8,z);scene.add(disk);
  const disk2=disk.clone();disk2.position.y=-height/2-.8;scene.add(disk2);
 }
 [50,100,150].forEach(z=>holeMark(0,-length/2+z));
 [50,100,139].forEach(z=>holeMark(0,length/2-z));
 // Milling areas are shown as shallow contrasting face patches at both ends.
 const millMat=new THREE.MeshStandardMaterial({color:0x344b65,metalness:.35,roughness:.55});
 function milling(z){
  const patch=new THREE.Mesh(new THREE.BoxGeometry(width-8,1.2,100),millMat);
  patch.position.set(0,height/2+.9,z);scene.add(patch);
 }
 milling(-length/2+50);milling(length/2-50);
 const grid=new THREE.GridHelper(3200,16,0x34465e,0x1c2a3c);grid.position.y=-height/2-40;scene.add(grid);
 camera.aspect=Math.max(260,host.clientWidth)/Math.max(260,host.clientHeight||300);camera.updateProjectionMatrix();
 const animate=()=>{threeFrame=requestAnimationFrame(animate);if(controls)controls.update();renderer.render(scene,camera)};
 animate();
 const oldResize=host._resizeHandler;if(oldResize)window.removeEventListener("resize",oldResize);
 host._resizeHandler=()=>{const w=Math.max(260,host.clientWidth),h=Math.max(260,host.clientHeight||300);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h)};
 window.addEventListener("resize",host._resizeHandler);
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
