/* GO SVT Interactive Whiteboard — classroom and live meeting tool. */
(() => {
  'use strict';
  let active = null;
  const css = `
  .gsvt-board{position:fixed;inset:3vh 3vw;margin:0;width:auto;height:auto;max-width:none;max-height:none;padding:0;z-index:2147483647;background:#fff;color:#18352b;border:1px solid #cbd8d0;border-radius:16px;box-shadow:0 24px 80px #0006;display:flex;flex-direction:column;direction:rtl;font-family:Cairo,Arial,sans-serif;overflow:hidden}
  .gsvt-board[hidden]{display:none}.gsvt-board::backdrop{background:rgba(0,0,0,.58);backdrop-filter:blur(2px)}.gsvt-board-head{padding:12px 16px;background:#123c30;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px}.gsvt-board-head strong{font-size:16px}.gsvt-board-tools{display:flex;gap:7px;flex-wrap:wrap;padding:10px;background:#f1f6f2;border-bottom:1px solid #dce7df;align-items:center}.gsvt-board button,.gsvt-board-tools select{border:1px solid #cbd8d0;border-radius:8px;padding:8px 11px;background:#fff;color:#214737;font:inherit;font-size:12px;cursor:pointer}.gsvt-board button.primary{background:#17684e;color:#fff;border-color:#17684e}.gsvt-board canvas{display:block;touch-action:none;flex:1;width:100%;min-height:180px;background-color:#fff;background-image:linear-gradient(#e9f0eb 1px,transparent 1px),linear-gradient(90deg,#e9f0eb 1px,transparent 1px);background-size:24px 24px;cursor:crosshair}.gsvt-board-note{font-size:11px;color:#667c70;padding:6px 12px;background:#f8faf8}.gsvt-board-launch{border:0;border-radius:10px;background:#17684e;color:white;padding:10px 14px;font:700 12px Cairo,Arial;cursor:pointer;box-shadow:0 5px 16px #123c3030}
  @media(max-width:600px){.gsvt-board{inset:1vh 1vw}.gsvt-board-tools{gap:5px}.gsvt-board button{padding:7px;font-size:11px}}
  `;
  function installStyle(){if(document.getElementById('gsvt-board-style'))return;const s=document.createElement('style');s.id='gsvt-board-style';s.textContent=css;document.head.append(s);}
  function open(options={}) {
    if(active){if(!active.el.open)active.el.showModal();return;}
    installStyle();
    const el=document.createElement('dialog');el.className='gsvt-board';el.setAttribute('aria-label','السبورة التفاعلية');
    el.innerHTML='<header class="gsvt-board-head"><strong>▤ السبورة التفاعلية</strong><button type="button" data-act="close">إغلاق ×</button></header><div class="gsvt-board-tools"><button class="primary" data-act="pen">✎ قلم</button><button data-act="erase">⌫ ممحاة</button><label>اللون <input data-color type="color" value="#173f35" aria-label="لون القلم"></label><label>السُمك <select data-width><option value="2">رفيع</option><option value="4" selected>متوسط</option><option value="8">عريض</option></select></label><button data-act="undo">تراجع</button><button data-act="clear">مسح السبورة</button><button data-act="save">حفظ صورة PNG</button></div><canvas aria-label="مساحة الكتابة والرسم"></canvas><div class="gsvt-board-note">ارسم أو اكتب مباشرة. في الاجتماع المباشر تتم مشاركة الرسومات مع الحاضرين؛ وفي القسم تبقى السبورة محلية على هذا الجهاز.</div>';
    document.body.append(el);el.showModal();
    const canvas=el.querySelector('canvas'),ctx=canvas.getContext('2d'),room=options.room||null;
    let mode='pen',color='#173f35',width=4,drawing=false,current=null,history=[];
    const resize=()=>{const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;const old=document.createElement('canvas');old.width=canvas.width;old.height=canvas.height;old.getContext('2d').drawImage(canvas,0,0);const ratio=window.devicePixelRatio||1;canvas.width=Math.round(rect.width*ratio);canvas.height=Math.round(rect.height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);if(old.width)ctx.drawImage(old,0,0,old.width,old.height,0,0,rect.width,rect.height);};
    const point=e=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
    const draw=stroke=>{ctx.save();ctx.globalCompositeOperation=stroke.erase?'destination-out':'source-over';ctx.strokeStyle=stroke.color||color;ctx.lineWidth=stroke.width||width;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();(stroke.points||[]).forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));if((stroke.points||[]).length===1){ctx.lineTo(stroke.points[0].x+.1,stroke.points[0].y+.1);}ctx.stroke();ctx.restore();};
    const publishPacket=packet=>{if(!room?.localParticipant)return Promise.resolve(false);return room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(packet)),{reliable:true}).then(()=>true).catch(()=>false);};
    const publish=stroke=>{void publishPacket({type:'gsvt-whiteboard-stroke',stroke});};
    const start=e=>{if(e.button!==undefined&&e.button!==0)return;drawing=true;current={color, width:mode==='erase'?Math.max(14,width*4):width,erase:mode==='erase',points:[point(e)]};canvas.setPointerCapture?.(e.pointerId);};
    const move=e=>{if(!drawing||!current)return;current.points.push(point(e));draw({ ...current,points:current.points.slice(-2)});};
    const end=()=>{if(!drawing||!current)return;drawing=false;history.push(current);publish(current);current=null;};
    canvas.addEventListener('pointerdown',start);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
    const onData=(payload)=>{try{const msg=JSON.parse(new TextDecoder().decode(payload));if(msg.type==='gsvt-whiteboard-stroke'&&msg.stroke)draw(msg.stroke);else if(msg.type==='gsvt-whiteboard-clear'){ctx.clearRect(0,0,canvas.width,canvas.height);history=[];}}catch(_){}};
    if(room?.on)room.on('dataReceived',onData);
    if(room && options.broadcastOpen) void publishPacket({type:'gsvt-whiteboard-open',version:1});
    el.addEventListener('click',e=>{const act=e.target.closest('[data-act]')?.dataset.act;if(!act)return;
      if(act==='close'){if(room?.off)room.off('dataReceived',onData);el.close();el.remove();active=null;window.removeEventListener('resize',resize);}
      if(act==='pen')mode='pen';if(act==='erase')mode='erase';
      if(act==='undo'){history.pop();ctx.clearRect(0,0,canvas.width,canvas.height);history.forEach(draw);}
      if(act==='clear'){ctx.clearRect(0,0,canvas.width,canvas.height);history=[];if(room?.localParticipant)room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({type:'gsvt-whiteboard-clear'})),{reliable:true}).catch(()=>{});}
      if(act==='save'){const a=document.createElement('a');a.download='GO-SVT-whiteboard.png';a.href=canvas.toDataURL('image/png');a.click();}
    });
    el.querySelector('[data-color]').addEventListener('input',e=>{color=e.target.value;mode='pen';});
    el.querySelector('[data-width]').addEventListener('change',e=>width=Number(e.target.value));
    active={el,resize,room,history,publishPacket};requestAnimationFrame(resize);window.addEventListener('resize',resize);
  }
  window.GOSVTWhiteboard=Object.freeze({open,isOpen:()=>!!active?.el?.open,sync:()=>{if(!active?.room?.localParticipant)return Promise.resolve(false);return active.publishPacket({type:'gsvt-whiteboard-open',version:1}).then(async ok=>{if(!ok)return false;for(const stroke of active.history)await active.publishPacket({type:'gsvt-whiteboard-stroke',stroke});return true;});}});
  function addClassroomLauncher(){
    if(document.querySelector('[data-gsvt-board-launch]'))return;
    const target=document.querySelector('#ts-dashboard:not([hidden]) .ts-content, #ss-dashboard:not([hidden]) .ss-content');
    if(!target)return;
    const button=document.createElement('button');button.type='button';button.className='gsvt-board-launch';button.dataset.gsvtBoardLaunch='true';button.textContent='▤ فتح السبورة التفاعلية';button.addEventListener('click',()=>open());target.prepend(button);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{addClassroomLauncher();new MutationObserver(addClassroomLauncher).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});});
  else {addClassroomLauncher();new MutationObserver(addClassroomLauncher).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});}
})();