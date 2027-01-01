(()=>{
'use strict';
const EPS=1e-8;
function clamp(value,min,max){return Math.min(max,Math.max(min,value));}
function createState(leftConcentration=100,rightConcentration=250){
 const leftVolume=50,rightVolume=50;
 return {leftVolume,rightVolume,leftSolute:leftConcentration*leftVolume,rightSolute:rightConcentration*rightVolume,step:0,totalLeftGain:0,initialLeftConcentration:leftConcentration,initialRightConcentration:rightConcentration};
}
function concentrations(state){
 return {left:state.leftSolute/state.leftVolume,right:state.rightSolute/state.rightVolume};
}
function calculateStep(state,rate=.02){
 const c=concentrations(state),gradient=c.left-c.right;
 let transfer=clamp(gradient*rate,-2.5,2.5);
 transfer=clamp(transfer,5-state.leftVolume,state.rightVolume-5);
 const next={...state,leftVolume:state.leftVolume+transfer,rightVolume:state.rightVolume-transfer,step:state.step+1,totalLeftGain:state.totalLeftGain+transfer};
 const after=concentrations(next);
 return {state:next,transfer,gradientBefore:gradient,gradientAfter:after.left-after.right,equilibrium:Math.abs(after.left-after.right)<.05};
}
const api={createState,concentrations,calculateStep};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof window!=='undefined')window.GOSVTMembraneTransportModel=api;
if(typeof document==='undefined')return;
const $=id=>document.getElementById(id);
const labels={
 ar:{run:'إيقاف مؤقت',start:'تشغيل تلقائي',step:'الخطوة: ',equilibrium:'اقترب النموذج من التوازن في هذا التمثيل.',towardA:'ينتقل الماء إجمالاً من B نحو A لأن تركيز المذاب أعلى في A.',towardB:'ينتقل الماء إجمالاً من A نحو B لأن تركيز المذاب أعلى في B.',balanced:'لا يظهر انتقال صافٍ مهم للماء في هذه الخطوة.',movementA:'من B إلى A',movementB:'من A إلى B',none:'لا انتقال صافٍ',notBalanced:'غير متوازن',balancedLabel:'قريب من التوازن',finished:'أصبح فرق التركيز صغيراً؛ أوقف التشغيل أو أعد ضبط النموذج.',reset:'أُعيد النموذج إلى شروط البداية.',updated:'تم تحديث النموذج. قارن الحجم والتركيز قبل الخطوة وبعدها.'},
 fr:{run:'Pause',start:'Démarrer',step:'Étape : ',equilibrium:'Le modèle se rapproche de l’équilibre dans cette représentation.',towardA:'L’eau se déplace globalement de B vers A, où la concentration en soluté est plus élevée.',towardB:'L’eau se déplace globalement de A vers B, où la concentration en soluté est plus élevée.',balanced:'Aucun déplacement net important n’apparaît à cette étape.',movementA:'De B vers A',movementB:'De A vers B',none:'Aucun déplacement net',notBalanced:'Hors équilibre',balancedLabel:'Proche de l’équilibre',finished:'L’écart de concentration est faible ; arrêtez ou réinitialisez le modèle.',reset:'Le modèle a été réinitialisé aux conditions initiales.',updated:'Modèle actualisé. Comparez le volume et la concentration avant et après cette étape.'},
 en:{run:'Pause',start:'Run',step:'Step: ',equilibrium:'The model is approaching equilibrium in this representation.',towardA:'Water moves overall from B to A because A has the higher solute concentration.',towardB:'Water moves overall from A to B because B has the higher solute concentration.',balanced:'No substantial net water movement is shown in this step.',movementA:'B to A',movementB:'A to B',none:'No net movement',notBalanced:'Not at equilibrium',balancedLabel:'Near equilibrium',finished:'The concentration difference is small; stop or reset the model.',reset:'The model has been reset to its initial conditions.',updated:'Model updated. Compare volume and concentration before and after this step.'}
};
let lang='ar',state=createState(),timer=null,initialLeft=100,initialRight=250;
function tr(key){return labels[lang][key];}
function setLanguage(next){
 if(!labels[next])return;lang=next;
 document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
 document.querySelectorAll('[data-ar][data-fr][data-en]').forEach(el=>{el.textContent=el.dataset[lang];});
 document.querySelectorAll('[data-language]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.language===lang)));
 $('run-water').textContent=timer?tr('run'):tr('start');
 render();
}
function render(){
 const c=concentrations(state),maxVolume=100;
 $('left-concentration-label').textContent=initialLeft+' mOsm/L';
 $('right-concentration-label').textContent=initialRight+' mOsm/L';
 $('volume-a').textContent=state.leftVolume.toFixed(1)+' mL';
 $('volume-b').textContent=state.rightVolume.toFixed(1)+' mL';
 $('concentration-a').textContent=c.left.toFixed(1)+' mOsm/L';
 $('concentration-b').textContent=c.right.toFixed(1)+' mOsm/L';
 $('liquid-a').style.height=(state.leftVolume/maxVolume*100)+'%';
 $('liquid-b').style.height=(state.rightVolume/maxVolume*100)+'%';
 $('gradient-value').textContent=(c.left-c.right>=0?'+':'')+(c.left-c.right).toFixed(1)+' mOsm/L';
 $('step-count').textContent=tr('step')+state.step;
 const delta=state.totalLeftGain;
 $('movement-value').textContent=Math.abs(delta)<.05?tr('none'):delta>0?tr('movementA'):tr('movementB');
 const eq=Math.abs(c.left-c.right)<.05;
 $('equilibrium-value').textContent=eq?tr('balancedLabel'):tr('notBalanced');
 $('water-direction').textContent=Math.abs(c.left-c.right)<.05?'H₂O ↔':c.left>c.right?'← H₂O':'H₂O →';
 $('interpretation').textContent=eq?tr('equilibrium'):c.left>c.right?tr('towardA'):tr('towardB');
 $('step-water').disabled=eq;
}
function step(){
 const result=calculateStep(state);
 state=result.state;render();
 if(result.equilibrium){stop();$('model-status').textContent=tr('finished');}
 else $('model-status').textContent=tr('updated');
}
function stop(){if(timer){clearInterval(timer);timer=null;}$('run-water').textContent=tr('start');}
function start(){if(timer){stop();return;}if(Math.abs(concentrations(state).left-concentrations(state).right)<.05)reset();$('run-water').textContent=tr('run');timer=setInterval(step,800);}
function reset(){
 stop();initialLeft=Number($('left-concentration').value);initialRight=Number($('right-concentration').value);
 state=createState(initialLeft,initialRight);
 $('model-status').textContent=tr('reset');
 render();
}
$('left-concentration').addEventListener('input',e=>{initialLeft=Number(e.target.value);$('left-concentration-label').textContent=initialLeft+' mOsm/L';});
$('right-concentration').addEventListener('input',e=>{initialRight=Number(e.target.value);$('right-concentration-label').textContent=initialRight+' mOsm/L';});
$('step-water').addEventListener('click',()=>{stop();step();});
$('run-water').addEventListener('click',start);
$('reset-water').addEventListener('click',reset);
document.querySelectorAll('[data-language]').forEach(b=>b.addEventListener('click',()=>setLanguage(b.dataset.language)));
try{if(localStorage.getItem('gosvt-theme')==='dark')document.documentElement.classList.add('dark');}catch(_){}
setLanguage('ar');
})();