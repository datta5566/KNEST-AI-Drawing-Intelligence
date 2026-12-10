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
function dxfSummary(text){
  const pairs=text.split(/\r?\n/), counts={};
  for(let i=0;i<pairs.length-1;i++){
    if(pairs[i].trim()==="0"){
      const type=pairs[i+1].trim();
      if(["LINE","LWPOLYLINE","POLYLINE","CIRCLE","ARC","ELLIPSE","SPLINE","INSERT","3DFACE","SOLID"].includes(type)) counts[type]=(counts[type]||0)+1;
    }
  }
  return counts;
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
    if(index===0) $("sourcePreview").innerHTML='<iframe title="Local PDF drawing preview" src="'+url+'"></iframe>';
    return {name:file.name,status:"READY",detail:"PDF signature verified. Browser PDF preview available; dimensions are not auto-extracted."};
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
    const counts=dxfSummary(textData), total=Object.values(counts).reduce((a,b)=>a+b,0);
    $("fileAnalysis").textContent="DXF basic check: "+total+" supported entity records found. "+Object.entries(counts).map(([k,v])=>k+": "+v).join(" · ")+" . This is not a full geometry parser and does not generate a solid.";
    if(index===0) $("sourcePreview").innerHTML='<div><b>DXF file read</b><p>Basic entity check complete.</p><pre style="white-space:pre-wrap;color:#cbd8e8">'+esc(Object.entries(counts).map(([k,v])=>k+": "+v).join("\n")||"No supported entities found")+'</pre><small>2D/3D geometry preview is not implemented.</small></div>';
    return {name:file.name,status:"READY",detail:"ASCII DXF read; basic entity count completed. No automatic 3D reconstruction."};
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
 const w=Math.max(10,Number(val("width"))||300),l=Math.max(10,Number(val("length"))||2400),h=Math.max(5,Number(val("thickness"))||50),scale=180/Math.max(w,l,h),a=Math.max(25,w*scale),b=Math.max(35,l*scale*.35),c=Math.max(12,h*scale),x=190,y=125;
 const pts=a=>a.map(p=>p.join(",")).join(" ");
 const top=[[x,y],[x+a,y-b*.45],[x+a+b,y],[x+b,y+b*.45]],front=[[x,y],[x+b,y+b*.45],[x+b,y+b*.45+c],[x,y+c]],side=[[x+b,y+b*.45],[x+a+b,y],[x+a+b,y+c],[x+b,y+b*.45+c]];
 $("modelView").innerHTML='<svg viewBox="0 0 520 300" role="img" aria-label="Illustrative isometric extrusion"><polygon points="'+pts(top)+'" fill="#93b6df" stroke="#e6efff" stroke-width="2"/><polygon points="'+pts(front)+'" fill="#416d9f" stroke="#e6efff" stroke-width="2"/><polygon points="'+pts(side)+'" fill="#27496f" stroke="#e6efff" stroke-width="2"/><text x="20" y="275" fill="#dbe7f7" font-size="13">Illustrative extrusion preview · mm</text></svg>';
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
