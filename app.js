const $=(id)=>document.getElementById(id),q=(s)=>Array.from(document.querySelectorAll(s));
const fileInput=$("fileInput"),uploadZone=$("uploadZone"),detectButton=$("detectButton"),downloadZipButton=$("downloadZipButton"),sourceCanvas=$("sourceCanvas"),statusMessage=$("statusMessage"),resultsGrid=$("resultsGrid"),resultsSummary=$("resultsSummary"),geminiApiKeyInput=$("geminiApiKey"),geminiModelInput=$("geminiModel"),selectAllSpritesButton=$("selectAllSpritesButton"),keepOnlySelectedButton=$("keepOnlySelectedButton"),restoreSpritesButton=$("restoreSpritesButton");
const toleranceInput=$("tolerance"),alphaThresholdInput=$("alphaThreshold"),minSizeInput=$("minSize"),paddingInput=$("padding"),useCornerSamplingInput=$("useCornerSampling"),transparentOnlyInput=$("transparentOnly");
const builderInput=$("builderInput"),builderUploadZone=$("builderUploadZone"),builderColumnsInput=$("builderColumns"),builderGapInput=$("builderGap"),builderPaddingInput=$("builderPadding"),buildSheetButton=$("buildSheetButton"),downloadSheetButton=$("downloadSheetButton"),downloadSheetJsonButton=$("downloadSheetJsonButton"),builderCanvas=$("builderCanvas"),builderStatusMessage=$("builderStatusMessage"),builderResultsGrid=$("builderResultsGrid"),builderSummary=$("builderSummary");
const tabButtons=q(".tab-button"),splitterPanel=$("splitterPanel"),builderPanel=$("builderPanel"),detectionModeInputs=q('input[name="detectionMode"]');
const ctx=sourceCanvas.getContext("2d",{willReadFrequently:true}),builderCtx=builderCanvas.getContext("2d",{willReadFrequently:true});
let loadedImage=null,loadedImageName="sprite",loadedImageFile=null,loadedImageDataUrl=null,spriteResults=[],builderImages=[],builderSheetDataUrl=null,builderLayoutData=null;

[
  [toleranceInput,$("toleranceValue"),(v)=>v],[alphaThresholdInput,$("alphaThresholdValue"),(v)=>v],[minSizeInput,$("minSizeValue"),(v)=>`${v} px`],[paddingInput,$("paddingValue"),(v)=>`${v} px`],
  [builderColumnsInput,$("builderColumnsValue"),(v)=>v],[builderGapInput,$("builderGapValue"),(v)=>`${v} px`],[builderPaddingInput,$("builderPaddingValue"),(v)=>`${v} px`],
].forEach(([i,o,f])=>{o.textContent=f(i.value);i.addEventListener("input",()=>o.textContent=f(i.value));});

tabButtons.forEach((b)=>b.addEventListener("click",()=>{const s=b.dataset.tab==="splitter";tabButtons.forEach((x)=>x.classList.toggle("active",x===b));splitterPanel.classList.toggle("active",s);builderPanel.classList.toggle("active",!s);}));
fileInput.addEventListener("change",(e)=>{const [f]=e.target.files;if(f)loadImageFile(f);});
builderInput.addEventListener("change",async(e)=>{const fs=Array.from(e.target.files||[]);if(fs.length)await addBuilderFiles(fs);});

detectButton.addEventListener("click",async()=>{if(!loadedImage)return;detectButton.disabled=true;downloadZipButton.disabled=true;try{await runDetection();}catch(e){statusMessage.textContent=e.message||"Detection failed.";console.error(e);}finally{detectButton.disabled=false;updateSpriteActionButtons();}});
downloadZipButton.addEventListener("click",downloadSpriteZip);
selectAllSpritesButton.addEventListener("click",()=>{spriteResults.forEach((s)=>{if(!s.removed)s.selected=true;});renderResults();});
keepOnlySelectedButton.addEventListener("click",()=>{spriteResults.forEach((s)=>{if(!s.selected)s.removed=true;});renderResults();redrawCanvas(spriteResults.filter((s)=>!s.removed).map((s)=>s.box));});
restoreSpritesButton.addEventListener("click",()=>{spriteResults.forEach((s)=>{s.removed=false;s.selected=true;});renderResults();redrawCanvas(spriteResults.map((s)=>s.box));});
buildSheetButton.addEventListener("click",buildSpriteSheet);
downloadSheetButton.addEventListener("click",()=>builderSheetDataUrl&&downloadDataUrl(builderSheetDataUrl,"sprite-sheet.png"));
downloadSheetJsonButton.addEventListener("click",()=>builderLayoutData&&downloadBlob(new Blob([JSON.stringify(builderLayoutData,null,2)],{type:"application/json"}),"sprite-sheet-layout.json"));

["dragenter","dragover"].forEach((n)=>{uploadZone.addEventListener(n,(e)=>{e.preventDefault();uploadZone.classList.add("drag-over");});builderUploadZone.addEventListener(n,(e)=>{e.preventDefault();builderUploadZone.classList.add("drag-over");});});
["dragleave","drop"].forEach((n)=>{uploadZone.addEventListener(n,(e)=>{e.preventDefault();uploadZone.classList.remove("drag-over");});builderUploadZone.addEventListener(n,(e)=>{e.preventDefault();builderUploadZone.classList.remove("drag-over");});});
uploadZone.addEventListener("drop",(e)=>{const [f]=e.dataTransfer.files;if(f)loadImageFile(f);});
builderUploadZone.addEventListener("drop",async(e)=>{const fs=Array.from(e.dataTransfer.files||[]);if(fs.length)await addBuilderFiles(fs);});

async function loadImageFile(file){try{loadedImageName=sanitizeBaseName(file.name);loadedImageFile=file;loadedImageDataUrl=await fileToDataUrl(file);loadedImage=await loadImage(loadedImageDataUrl);sourceCanvas.width=loadedImage.width;sourceCanvas.height=loadedImage.height;ctx.clearRect(0,0,loadedImage.width,loadedImage.height);ctx.drawImage(loadedImage,0,0);spriteResults=[];resultsGrid.innerHTML="";resultsSummary.textContent="Ready to detect sprites.";detectButton.disabled=false;downloadZipButton.disabled=true;statusMessage.textContent=`Loaded ${file.name} (${loadedImage.width} x ${loadedImage.height}).`;updateSpriteActionButtons();}catch(e){loadedImage=null;loadedImageFile=null;loadedImageDataUrl=null;detectButton.disabled=true;downloadZipButton.disabled=true;resultsGrid.innerHTML="";resultsSummary.textContent="No sprites detected yet.";statusMessage.textContent="That file could not be read as an image.";updateSpriteActionButtons();console.error(e);}}
async function addBuilderFiles(files){builderStatusMessage.textContent=`Loading ${files.length} file${files.length===1?"":"s"}...`;for(const file of files){try{const dataUrl=await fileToDataUrl(file),image=await loadImage(dataUrl);builderImages.push({id:createId(),name:file.name,baseName:sanitizeBaseName(file.name),width:image.width,height:image.height,dataUrl,image});}catch(e){console.error(e);}}builderSheetDataUrl=null;builderLayoutData=null;renderBuilderImages();buildSheetButton.disabled=builderImages.length===0;downloadSheetButton.disabled=true;downloadSheetJsonButton.disabled=true;builderStatusMessage.textContent=builderImages.length?`${builderImages.length} frame${builderImages.length===1?"":"s"} ready to build.`:"Upload multiple images to begin building a sprite sheet.";}
async function runDetection(){const mode=getDetectionMode(),imageData=ctx.getImageData(0,0,sourceCanvas.width,sourceCanvas.height),localOptions=getLocalOptions();statusMessage.textContent=mode==="local"?"Running local sprite detection...":`Running ${mode==="gemini"?"Gemini":"Hybrid"} detection...`;let boxes=[],sourceLabel="";if(mode==="local"){boxes=runLocalDetection(imageData,localOptions);sourceLabel="Local detection";}else if(mode==="gemini"){boxes=await runGeminiDetection();sourceLabel="Gemini detection";}else{try{boxes=await runGeminiDetection();sourceLabel="Gemini detection";if(!boxes.length){boxes=runLocalDetection(imageData,localOptions);sourceLabel="Hybrid fallback to local detection";}}catch(e){console.error(e);boxes=runLocalDetection(imageData,localOptions);sourceLabel="Hybrid fallback to local detection";}}spriteResults=boxes.map((box,index)=>Object.assign(exportSprite(imageData,box,index+1),{selected:true,removed:false}));redrawCanvas(boxes);renderResults();statusMessage.textContent=boxes.length?`${sourceLabel} found ${boxes.length} sprite${boxes.length===1?"":"s"}. Review them, remove any bad ones, then download the ZIP.`:`${sourceLabel} found no sprites. Try another mode or adjust the settings.`;}
async function runGeminiDetection(){const apiKey=geminiApiKeyInput.value.trim(),model=geminiModelInput.value.trim()||"gemini-2.5-pro";if(!apiKey)throw new Error("Gemini API key is required for Gemini mode.");if(!loadedImageFile||!loadedImageDataUrl||!loadedImage)throw new Error("Load an image before running Gemini detection.");const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents:[{parts:[{text:buildGeminiPrompt(loadedImage.width,loadedImage.height)},{inline_data:{mime_type:loadedImageFile.type||"image/png",data:loadedImageDataUrl.split(",")[1]}}]}],generationConfig:{temperature:0.1,responseMimeType:"application/json"}})});if(!response.ok)throw new Error(`Gemini request failed: ${response.status} ${await response.text()}`);const payload=await response.json(),raw=extractGeminiText(payload);return dedupeBoxes(parseGeminiBoxes(raw,loadedImage.width,loadedImage.height,Number(paddingInput.value)));}
function buildSpriteSheet(){if(!builderImages.length)return;const columns=Number(builderColumnsInput.value),gap=Number(builderGapInput.value),padding=Number(builderPaddingInput.value),rows=Math.ceil(builderImages.length/columns),cellWidth=Math.max(...builderImages.map((i)=>i.width))+padding*2,cellHeight=Math.max(...builderImages.map((i)=>i.height))+padding*2,sheetWidth=columns*cellWidth+Math.max(0,columns-1)*gap,sheetHeight=rows*cellHeight+Math.max(0,rows-1)*gap;builderCanvas.width=sheetWidth;builderCanvas.height=sheetHeight;builderCtx.clearRect(0,0,sheetWidth,sheetHeight);const frames=builderImages.map((item,index)=>{const column=index%columns,row=Math.floor(index/columns),cellX=column*(cellWidth+gap),cellY=row*(cellHeight+gap),drawX=cellX+padding+Math.floor((cellWidth-padding*2-item.width)/2),drawY=cellY+padding+Math.floor((cellHeight-padding*2-item.height)/2);builderCtx.drawImage(item.image,drawX,drawY);return{name:item.baseName,source:item.name,frame:{x:drawX,y:drawY,width:item.width,height:item.height},cell:{x:cellX,y:cellY,width:cellWidth,height:cellHeight}};});builderSheetDataUrl=builderCanvas.toDataURL("image/png");builderLayoutData={meta:{image:"sprite-sheet.png",sheetWidth,sheetHeight,columns,rows,gap,padding,cellWidth,cellHeight,count:builderImages.length},frames};builderStatusMessage.textContent=`Built sprite sheet with ${builderImages.length} frame${builderImages.length===1?"":"s"}.`;downloadSheetButton.disabled=false;downloadSheetJsonButton.disabled=false;}
async function downloadSpriteZip(){const active=spriteResults.filter((s)=>!s.removed);if(!active.length)return;if(!window.JSZip){statusMessage.textContent="ZIP library did not load. Refresh and try again.";return;}downloadZipButton.disabled=true;statusMessage.textContent=`Preparing ZIP with ${active.length} sprite${active.length===1?"":"s"}...`;try{const zip=new window.JSZip();active.forEach((s)=>zip.file(s.filename,s.dataUrl.split(",")[1],{base64:true}));downloadBlob(await zip.generateAsync({type:"blob"}),`${loadedImageName||"sprites"}-sprites.zip`);statusMessage.textContent=`ZIP downloaded with ${active.length} sprite${active.length===1?"":"s"}.`;}catch(e){statusMessage.textContent="ZIP creation failed.";console.error(e);}finally{downloadZipButton.disabled=false;updateSpriteActionButtons();}}
function renderResults(){resultsGrid.innerHTML="";const active=spriteResults.filter((s)=>!s.removed),selected=active.filter((s)=>s.selected);if(!spriteResults.length){resultsSummary.textContent="No sprites detected yet.";updateSpriteActionButtons();return;}resultsSummary.textContent=`${active.length} of ${spriteResults.length} sprite${spriteResults.length===1?"":"s"} kept. ${selected.length} selected for keep actions.`;spriteResults.forEach((sprite,index)=>{const card=document.createElement("article");card.className=`sprite-card${sprite.removed?" removed":""}`;const preview=document.createElement("div");preview.className="sprite-preview";const image=document.createElement("img");image.src=sprite.dataUrl;image.alt=`Sprite ${index+1}`;preview.appendChild(image);const meta=document.createElement("div");meta.className="sprite-meta";meta.textContent=`#${index+1} | ${sprite.width} x ${sprite.height}`;const controls=document.createElement("div");controls.className="card-controls";const label=document.createElement("label");label.className="inline-check";const checkbox=document.createElement("input");checkbox.type="checkbox";checkbox.checked=!!sprite.selected;checkbox.disabled=!!sprite.removed;checkbox.addEventListener("change",()=>{sprite.selected=checkbox.checked;renderResults();});label.append(checkbox,Object.assign(document.createElement("span"),{textContent:"Select"}));const toggle=document.createElement("button");toggle.className="secondary";toggle.textContent=sprite.removed?"Restore":"Remove";toggle.addEventListener("click",()=>{sprite.removed=!sprite.removed;sprite.selected=!sprite.removed;renderResults();redrawCanvas(spriteResults.filter((x)=>!x.removed).map((x)=>x.box));});controls.append(label,toggle);card.append(preview,meta,controls);resultsGrid.appendChild(card);});updateSpriteActionButtons();}
function renderBuilderImages(){builderResultsGrid.innerHTML="";if(!builderImages.length){builderSummary.textContent="No frames uploaded yet.";return;}builderSummary.textContent=`${builderImages.length} frame${builderImages.length===1?"":"s"} loaded.`;builderImages.forEach((item,index)=>{const card=document.createElement("article");card.className="sprite-card";const preview=document.createElement("div");preview.className="sprite-preview";const image=document.createElement("img");image.src=item.dataUrl;image.alt=item.name;preview.appendChild(image);const meta=document.createElement("div");meta.className="sprite-meta";meta.textContent=`#${index+1} | ${item.width} x ${item.height}`;const removeButton=document.createElement("button");removeButton.className="secondary";removeButton.textContent="Remove Frame";removeButton.addEventListener("click",()=>{builderImages=builderImages.filter((x)=>x.id!==item.id);builderSheetDataUrl=null;builderLayoutData=null;renderBuilderImages();buildSheetButton.disabled=builderImages.length===0;downloadSheetButton.disabled=true;downloadSheetJsonButton.disabled=true;builderStatusMessage.textContent=builderImages.length?`${builderImages.length} frame${builderImages.length===1?"":"s"} ready to build.`:"Upload multiple images to begin building a sprite sheet.";builderCtx.clearRect(0,0,builderCanvas.width,builderCanvas.height);});card.append(preview,meta,removeButton);builderResultsGrid.appendChild(card);});}
function updateSpriteActionButtons(){const active=spriteResults.filter((s)=>!s.removed),selected=active.filter((s)=>s.selected);downloadZipButton.disabled=!active.length;selectAllSpritesButton.disabled=!active.length;keepOnlySelectedButton.disabled=!selected.length;restoreSpritesButton.disabled=active.length===spriteResults.length||!spriteResults.length;}
function getDetectionMode(){const selected=detectionModeInputs.find((i)=>i.checked);return selected?selected.value:"gemini";}
function getLocalOptions(){return{tolerance:Number(toleranceInput.value),alphaThreshold:Number(alphaThresholdInput.value),minPixels:Number(minSizeInput.value),padding:Number(paddingInput.value),useCornerSampling:useCornerSamplingInput.checked,transparentOnly:transparentOnlyInput.checked};}
function runLocalDetection(imageData,options){
  if(window.cv&&window.cv.Mat){
    try{return detectSpritesWithOpenCv(imageData,options);}catch(e){console.error("OpenCV detection failed, falling back.",e);}
  }
  return detectSprites(imageData,options,options.useCornerSampling?estimateBackgroundColor(imageData):null);
}
function buildGeminiPrompt(width,height){return[
  "You are a sprite extraction assistant for 2D game art and pixel-art assets.",
  `The input image dimensions are width ${width} pixels and height ${height} pixels.`,
  "The image may contain multiple sprites, frames, poses, or asset variants that should be exported separately.",
  "The image may also contain pixelated background texture, uneven background colors, noisy filler, shadows, glows, or decorative details that are not part of the sprite boundary.",
  "Your task is to find each separate usable sprite or frame intended for export.",
  "Before deciding each box, mentally simulate drawing a thick high-contrast outline around the true sprite boundary to separate the foreground sprite from the noisy background.",
  "When reasoning about the outline color, prefer a bold artificial boundary color that contrasts with the sprite and background: use red if red is not dominant, otherwise use green if green is not dominant, otherwise use blue.",
  "Also mentally simulate adding a clean white gutter between neighboring sprites so each sprite becomes an isolated export region with visible separation from the next sprite.",
  "If two nearby sprites almost touch, imagine a narrow white artificial gutter between them and use that gutter to decide separate crop boundaries.",
  "Do not output the outline itself. Use this imagined outline only to reason about the true safe crop boundary.",
  "Return only strict JSON with this shape:",
  '{"sprites":[{"x":0,"y":0,"width":0,"height":0,"label":"sprite"}]}',
  "Detection rules:",
  "- Use pixel coordinates, not normalized coordinates.",
  "- x and y are the top-left corner.",
  "- width and height are the crop size.",
  "- Return one bounding box per separate sprite or frame.",
  "- Do not merge nearby sprites into one large box unless they are clearly a single combined asset.",
  "- Prefer separating sprites rather than combining multiple sprites into one box.",
  "- Always prefer a result that leaves a visible conceptual white gutter between neighboring sprites rather than a merged box.",
  "- If two sprites are adjacent, estimate the dividing line where a clean white gutter would exist and split there.",
  "- Include the full visible silhouette of each sprite.",
  "- Treat single-pixel outlines, anti-aliased edges, jagged pixel-art edges, and thin details as part of the sprite.",
  "- Do not crop too tightly if it would cut off outlines, hair, weapons, glow edges, or feet.",
  "- Imagine the boundary as a bold clean contour that wraps only the exportable sprite and excludes surrounding background noise.",
  "- If the sprite boundary is hard to see because the background is pixelated or visually similar, estimate where that bold artificial contour would go and crop from that estimated contour.",
  "- Ignore checkerboards, patterned backgrounds, empty spacing, decorative noise, and background texture unless they are clearly part of the sprite itself.",
  "- If a sprite has a soft shadow or glow that looks intentional and attached to the sprite, include it.",
  "- Ignore tiny isolated pixels or tiny debris that are not useful sprite content.",
  "- If a sprite is partially surrounded by messy background, still estimate the best tight but safe bounding box for the actual sprite.",
  "- If the image contains character sheets or item sheets, detect each frame or asset separately.",
  "- Do not include markdown fences or any explanation text.",
  "The goal is usable sprite export boxes for game-asset workflow, not generic object detection."
].join("\n");}
function extractGeminiText(payload){const text=payload?.candidates?.[0]?.content?.parts?.map((p)=>p.text||"").join("").trim();if(!text)throw new Error("Gemini returned no text content.");return text;}
function parseGeminiBoxes(rawText,imageWidth,imageHeight,padding){let parsed;try{parsed=JSON.parse(rawText);}catch{parsed=JSON.parse(rawText.replace(/```json|```/g,"").trim());}const rawSprites=Array.isArray(parsed)?parsed:parsed.sprites;if(!Array.isArray(rawSprites))throw new Error("Gemini response did not contain a sprites array.");return rawSprites.map((s)=>normalizeGeminiBox(s,imageWidth,imageHeight,padding)).filter(Boolean);}
function normalizeGeminiBox(sprite,imageWidth,imageHeight,padding){if(!sprite||typeof sprite!=="object")return null;const x=Math.max(0,Math.round(Number(sprite.x))),y=Math.max(0,Math.round(Number(sprite.y))),width=Math.round(Number(sprite.width)),height=Math.round(Number(sprite.height));if([x,y,width,height].some((n)=>!Number.isFinite(n))||width<=1||height<=1)return null;return applyPadding({minX:x,minY:y,maxX:Math.min(imageWidth-1,x+width-1),maxY:Math.min(imageHeight-1,y+height-1)},padding,imageWidth,imageHeight);}
function dedupeBoxes(boxes){const out=[];for(const box of boxes){if(!out.some((e)=>boxSimilarity(e,box)>.92))out.push(box);}return out.sort(sortBoxes);}
function boxSimilarity(a,b){const x1=Math.max(a.minX,b.minX),y1=Math.max(a.minY,b.minY),x2=Math.min(a.maxX,b.maxX),y2=Math.min(a.maxY,b.maxY),w=Math.max(0,x2-x1+1),h=Math.max(0,y2-y1+1),overlap=w*h,areaA=(a.maxX-a.minX+1)*(a.maxY-a.minY+1),areaB=(b.maxX-b.minX+1)*(b.maxY-b.minY+1),union=areaA+areaB-overlap;return union<=0?0:overlap/union;}
function estimateBackgroundColor(imageData){const {width,height,data}=imageData,points=[[0,0],[width-1,0],[0,height-1],[width-1,height-1],[Math.floor(width/2),0],[Math.floor(width/2),height-1],[0,Math.floor(height/2)],[width-1,Math.floor(height/2)]];let r=0,g=0,b=0;for(const [x,y] of points){const i=(y*width+x)*4;r+=data[i];g+=data[i+1];b+=data[i+2];}return{r:r/points.length,g:g/points.length,b:b/points.length};}
function buildForegroundMask(imageData,options){
  const {width,height,data}=imageData,bg=estimateBackgroundColor(imageData),candidate=new Uint8Array(width*height),background=new Uint8Array(width*height),queue=new Int32Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4,pos=y*width+x,a=data[i+3],dist=colorDistance(data[i],data[i+1],data[i+2],bg.r,bg.g,bg.b);
    candidate[pos]=options.transparentOnly?(a<=options.alphaThreshold?1:0):((a<=options.alphaThreshold||dist<=options.tolerance)?1:0);
  }
  let head=0,tail=0;
  const push=(x,y)=>{const pos=y*width+x;if(candidate[pos]&&!background[pos]){background[pos]=1;queue[tail++]=pos;}};
  for(let x=0;x<width;x++){push(x,0);push(x,height-1);}
  for(let y=0;y<height;y++){push(0,y);push(width-1,y);}
  while(head<tail){
    const pos=queue[head++],x=pos%width,y=(pos-x)/width;
    if(x>0)push(x-1,y); if(x<width-1)push(x+1,y); if(y>0)push(x,y-1); if(y<height-1)push(x,y+1);
  }
  const mask=new Uint8Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4,pos=y*width+x,a=data[i+3];
    mask[pos]=!background[pos]&&a>options.alphaThreshold?255:0;
  }
  return mask;
}
function findDenseRanges(values,minRatio,minGap){
  const ranges=[]; let start=-1,gap=0;
  for(let i=0;i<values.length;i++){
    if(values[i]>minRatio){ if(start===-1) start=i; gap=0; }
    else if(start!==-1){ gap++; if(gap>=minGap){ ranges.push([start,i-gap]); start=-1; gap=0; } }
  }
  if(start!==-1) ranges.push([start,values.length-1]);
  return ranges.filter(([a,b])=>b-a>=2);
}
function gridBoxesFromMask(mask,width,height,options){
  const colDensity=new Array(width).fill(0),rowDensity=new Array(height).fill(0);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) if(mask[y*width+x]){ colDensity[x]++; rowDensity[y]++; }
  const colRanges=findDenseRanges(colDensity.map((v)=>v/height),0.03,Math.max(2,Math.floor(width*0.01)));
  const rowRanges=findDenseRanges(rowDensity.map((v)=>v/width),0.03,Math.max(2,Math.floor(height*0.01)));
  if(!colRanges.length||!rowRanges.length) return [];
  const boxes=[];
  for(const [minY,maxY] of rowRanges) for(const [minX,maxX] of colRanges){
    let tightMinX=maxX,tightMaxX=minX,tightMinY=maxY,tightMaxY=minY,count=0;
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++) if(mask[y*width+x]){
      count++; if(x<tightMinX) tightMinX=x; if(x>tightMaxX) tightMaxX=x; if(y<tightMinY) tightMinY=y; if(y>tightMaxY) tightMaxY=y;
    }
    if(count>=options.minPixels) boxes.push(applyPadding({minX:tightMinX,minY:tightMinY,maxX:tightMaxX,maxY:tightMaxY},options.padding,width,height));
  }
  return dedupeBoxes(boxes);
}
function detectBoxesFromMask(mask,width,height,options){
  const visited=new Uint8Array(width*height),boxes=[],qx=new Int32Array(width*height),qy=new Int32Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const pos=y*width+x;
    if(!mask[pos]||visited[pos])continue;
    let head=0,tail=0,minX=x,maxX=x,minY=y,maxY=y,count=0;
    visited[pos]=1;qx[tail]=x;qy[tail]=y;tail++;
    while(head<tail){
      const cx=qx[head],cy=qy[head];head++;count++;
      if(cx<minX)minX=cx;if(cx>maxX)maxX=cx;if(cy<minY)minY=cy;if(cy>maxY)maxY=cy;
      for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
        if(!ox&&!oy)continue; const nx=cx+ox,ny=cy+oy;
        if(nx<0||ny<0||nx>=width||ny>=height)continue;
        const np=ny*width+nx; if(!mask[np]||visited[np])continue;
        visited[np]=1;qx[tail]=nx;qy[tail]=ny;tail++;
      }
    }
    if(count>=options.minPixels)boxes.push(applyPadding({minX,maxX,minY,maxY},options.padding,width,height));
  }
  return boxes.sort(sortBoxes);
}
function isHugeBox(box,width,height){
  const area=(box.maxX-box.minX+1)*(box.maxY-box.minY+1);
  return area/(width*height)>0.8;
}
function splitLargeBoxByWhitespace(mask,width,height,box,options){
  const boxes=[];
  const recurse=(b,depth)=>{
    if(depth>4){boxes.push(b);return;}
    const w=b.maxX-b.minX+1,h=b.maxY-b.minY+1;
    let bestCol=-1,bestColScore=1e9,bestRow=-1,bestRowScore=1e9;
    for(let x=b.minX+2;x<=b.maxX-2;x++){
      let count=0;
      for(let y=b.minY;y<=b.maxY;y++) count+=mask[y*width+x]?1:0;
      const ratio=count/h;
      if(ratio<bestColScore){bestColScore=ratio;bestCol=x;}
    }
    for(let y=b.minY+2;y<=b.maxY-2;y++){
      let count=0;
      for(let x=b.minX;x<=b.maxX;x++) count+=mask[y*width+x]?1:0;
      const ratio=count/w;
      if(ratio<bestRowScore){bestRowScore=ratio;bestRow=y;}
    }
    if(bestColScore<0.08 && w>=24){
      recurse({minX:b.minX,minY:b.minY,maxX:bestCol-1,maxY:b.maxY},depth+1);
      recurse({minX:bestCol+1,minY:b.minY,maxX:b.maxX,maxY:b.maxY},depth+1);
      return;
    }
    if(bestRowScore<0.08 && h>=24){
      recurse({minX:b.minX,minY:b.minY,maxX:b.maxX,maxY:bestRow-1},depth+1);
      recurse({minX:b.minX,minY:bestRow+1,maxX:b.maxX,maxY:b.maxY},depth+1);
      return;
    }
    boxes.push(b);
  };
  recurse(box,0);
  return boxes.filter((b)=>((b.maxX-b.minX+1)*(b.maxY-b.minY+1))>=options.minPixels).map((b)=>applyPadding(b,0,width,height));
}
function boxesFromMarkerMat(markers,width,height,options){
  const labels=markers.data32S,boxes=new Map();
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const label=labels[y*width+x];
    if(label<=1)continue;
    const box=boxes.get(label)||{minX:x,maxX:x,minY:y,maxY:y,count:0};
    if(x<box.minX)box.minX=x; if(x>box.maxX)box.maxX=x; if(y<box.minY)box.minY=y; if(y>box.maxY)box.maxY=y; box.count++;
    boxes.set(label,box);
  }
  return Array.from(boxes.values()).filter((b)=>b.count>=options.minPixels).map((b)=>applyPadding(b,options.padding,width,height)).sort(sortBoxes);
}
function detectSprites(imageData,options,bg){const {width,height,data}=imageData,fg=new Uint8Array(width*height),visited=new Uint8Array(width*height);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4,a=data[i+3];fg[y*width+x]=a>options.alphaThreshold&&((options.transparentOnly||!bg)||colorDistance(data[i],data[i+1],data[i+2],bg.r,bg.g,bg.b)>options.tolerance)?1:0;}const boxes=[],qx=new Int32Array(width*height),qy=new Int32Array(width*height);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const pos=y*width+x;if(!fg[pos]||visited[pos])continue;let head=0,tail=0,minX=x,maxX=x,minY=y,maxY=y,count=0;visited[pos]=1;qx[tail]=x;qy[tail]=y;tail++;while(head<tail){const cx=qx[head],cy=qy[head];head++;count++;if(cx<minX)minX=cx;if(cx>maxX)maxX=cx;if(cy<minY)minY=cy;if(cy>maxY)maxY=cy;for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){if(!ox&&!oy)continue;const nx=cx+ox,ny=cy+oy;if(nx<0||ny<0||nx>=width||ny>=height)continue;const np=ny*width+nx;if(!fg[np]||visited[np])continue;visited[np]=1;qx[tail]=nx;qy[tail]=ny;tail++;}}if(count>=options.minPixels)boxes.push(applyPadding({minX,maxX,minY,maxY},options.padding,width,height));}return boxes.sort(sortBoxes);}
function detectSpritesWithOpenCv(imageData,options){
  const rawMask=buildForegroundMask(imageData,options);
  const gridBoxes=gridBoxesFromMask(rawMask,imageData.width,imageData.height,options);
  if(gridBoxes.length>1) return gridBoxes;
  const cv=window.cv,src=cv.matFromImageData(imageData),rgb=new cv.Mat(),mask=cv.matFromArray(imageData.height,imageData.width,cv.CV_8UC1,rawMask),opened=new cv.Mat(),closed=new cv.Mat(),sureBg=new cv.Mat(),dist=new cv.Mat(),distNorm=new cv.Mat(),sureFgFloat=new cv.Mat(),sureFg=new cv.Mat(),unknown=new cv.Mat(),markers=new cv.Mat(),kernel=cv.Mat.ones(3,3,cv.CV_8U);
  const mats=[src,rgb,mask,opened,closed,sureBg,dist,distNorm,sureFgFloat,sureFg,unknown,markers,kernel];
  try{
    cv.cvtColor(src,rgb,cv.COLOR_RGBA2RGB);
    cv.morphologyEx(mask,opened,cv.MORPH_OPEN,kernel);
    cv.morphologyEx(opened,closed,cv.MORPH_CLOSE,kernel);
    cv.dilate(closed,sureBg,kernel,new cv.Point(-1,-1),1);
    cv.distanceTransform(closed,dist,cv.DIST_L2,5);
    cv.normalize(dist,distNorm,0,1,cv.NORM_MINMAX);
    cv.threshold(distNorm,sureFgFloat,0.16,1,cv.THRESH_BINARY);
    sureFgFloat.convertTo(sureFg,cv.CV_8U,255);
    cv.subtract(sureBg,sureFg,unknown);
    cv.connectedComponents(sureFg,markers);
    for(let i=0;i<markers.data32S.length;i++){markers.data32S[i]=markers.data32S[i]+1;}
    for(let i=0;i<unknown.data.length;i++){if(unknown.data[i]===255)markers.data32S[i]=0;}
    cv.watershed(rgb,markers);
    let boxes=boxesFromMarkerMat(markers,imageData.width,imageData.height,options);
    if(!boxes.length) boxes=detectBoxesFromMask(rawMask,imageData.width,imageData.height,options);
    if(boxes.length===1&&isHugeBox(boxes[0],imageData.width,imageData.height)){
      const splitBoxes=splitLargeBoxByWhitespace(rawMask,imageData.width,imageData.height,boxes[0],options);
      if(splitBoxes.length>1) boxes=splitBoxes;
    }
    return boxes.length&&!((boxes.length===1)&&isHugeBox(boxes[0],imageData.width,imageData.height))?dedupeBoxes(boxes):detectSprites(imageData,options,options.useCornerSampling?estimateBackgroundColor(imageData):null);
  }finally{
    mats.forEach((m)=>{try{m.delete();}catch{}});
  }
}
function sortBoxes(a,b){return Math.abs(a.minY-b.minY)>8?a.minY-b.minY:a.minX-b.minX;}
function applyPadding(box,padding,width,height){return{minX:Math.max(0,box.minX-padding),minY:Math.max(0,box.minY-padding),maxX:Math.min(width-1,box.maxX+padding),maxY:Math.min(height-1,box.maxY+padding)};}
function exportSprite(imageData,box,index){const width=box.maxX-box.minX+1,height=box.maxY-box.minY+1,canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;const c=canvas.getContext("2d"),spriteData=c.createImageData(width,height);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const s=((box.minY+y)*imageData.width+(box.minX+x))*4,t=(y*width+x)*4;spriteData.data[t]=imageData.data[s];spriteData.data[t+1]=imageData.data[s+1];spriteData.data[t+2]=imageData.data[s+2];spriteData.data[t+3]=imageData.data[s+3];}c.putImageData(spriteData,0,0);return{box,width,height,dataUrl:canvas.toDataURL("image/png"),filename:`${loadedImageName}-${String(index).padStart(2,"0")}.png`};}
function redrawCanvas(boxes){ctx.clearRect(0,0,sourceCanvas.width,sourceCanvas.height);ctx.drawImage(loadedImage,0,0);ctx.save();ctx.lineWidth=2;ctx.font="16px Georgia";boxes.forEach((box,index)=>{const w=box.maxX-box.minX+1,h=box.maxY-box.minY+1;ctx.strokeStyle="rgba(214, 90, 49, 0.95)";ctx.fillStyle="rgba(214, 90, 49, 0.14)";ctx.strokeRect(box.minX,box.minY,w,h);ctx.fillRect(box.minX,box.minY,w,h);ctx.fillStyle="#1d1a16";ctx.fillText(String(index+1),box.minX+6,Math.max(16,box.minY+18));});ctx.restore();}
function colorDistance(r1,g1,b1,r2,g2,b2){const dr=r1-r2,dg=g1-g2,db=b1-b2;return Math.sqrt(dr*dr+dg*dg+db*db);}
function fileToDataUrl(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);});}
function loadImage(src){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=src;});}
function sanitizeBaseName(filename){return filename.replace(/\.[^.]+$/,"").replace(/[^a-z0-9-_]+/gi,"-").replace(/^-+|-+$/g,"")||"sprite";}
function createId(){return`${Date.now()}-${Math.random().toString(16).slice(2)}`;}
function downloadDataUrl(dataUrl,filename){const a=document.createElement("a");a.href=dataUrl;a.download=filename;document.body.appendChild(a);a.click();a.remove();}
function downloadBlob(blob,filename){const url=URL.createObjectURL(blob);downloadDataUrl(url,filename);setTimeout(()=>URL.revokeObjectURL(url),1000);}
