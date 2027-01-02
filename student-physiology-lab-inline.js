(()=>{
'use strict';
const data={
ar:{
digestive:{title:'الجهاز الهضمي',stages:[
['الفم','👄','يُقطّع الطعام ويُمزج باللعاب لتبدأ عملية الهضم.','الهضم يبدأ في الفم، وليس في المعدة.'],
['المريء','〰️','ينقل اللقمة نحو المعدة بواسطة حركات عضلية متناسقة.','الحركة الدودية تساعد على دفع الطعام.'],
['المعدة','🫙','تخلط الطعام بالعصارة المعدية وتساهم في هضم البروتينات.','العصارة المعدية ذات وسط حمضي.'],
['الأمعاء الدقيقة','🌀','يكتمل معظم الهضم الكيميائي وتُمتص المغذيات عبر جدارها.','الزغابات تزيد مساحة الامتصاص.'],
['الأمعاء الغليظة','♻️','يُمتص جزء كبير من الماء وتتشكل الفضلات.','تساهم بكتيريا الأمعاء في توازن الوسط المعوي.']]},
respiratory:{title:'الجهاز التنفسي',stages:[
['الأنف','👃','يدخل الهواء ويُرشّح ويُدفّأ ويُرطّب قبل وصوله إلى الرئتين.','التنفس عبر الأنف يساعد على تهيئة الهواء.'],
['القصبة الهوائية','〰️','تنقل الهواء نحو الشعب الهوائية، وتساهم الأهداب والمخاط في تنقيته.','الأهداب تحرك المخاط نحو البلعوم.'],
['الشعب والقصيبات','🌿','توزع الهواء داخل الرئتين وصولاً إلى المناطق التنفسية.','تتفرع القصيبات إلى قنوات دقيقة.'],
['الحويصلات الهوائية','🫧','يحدث تبادل O₂ وCO₂ بين الهواء والدم عبر جدار رقيق.','الانتشار يتم وفق فرق الضغط الجزئي للغازات.']]}
},
fr:{
digestive:{title:'Appareil digestif',stages:[
['Bouche','👄','Les aliments sont broyés et mélangés à la salive : la digestion commence.','La digestion commence dans la bouche, pas dans l’estomac.'],
['Œsophage','〰️','Il conduit le bol alimentaire vers l’estomac grâce aux mouvements péristaltiques.','Le péristaltisme propulse les aliments.'],
['Estomac','🫙','Il brasse les aliments et le suc gastrique participe notamment à la digestion des protéines.','Le suc gastrique est acide.'],
['Intestin grêle','🌀','La digestion se poursuit et la majorité des nutriments y sont absorbés.','Les villosités augmentent la surface d’absorption.'],
['Gros intestin','♻️','Une partie importante de l’eau est absorbée et les matières fécales se forment.','Le microbiote intestinal participe à l’équilibre digestif.']]},
respiratory:{title:'Appareil respiratoire',stages:[
['Nez','👃','L’air est filtré, réchauffé et humidifié avant d’atteindre les poumons.','La respiration nasale prépare l’air inspiré.'],
['Trachée','〰️','Elle conduit l’air vers les bronches ; le mucus et les cils contribuent à le filtrer.','Les cils déplacent le mucus vers le pharynx.'],
['Bronches et bronchioles','🌿','Elles distribuent l’air dans les poumons jusqu’aux zones respiratoires.','Les bronchioles se ramifient en conduits fins.'],
['Alvéoles pulmonaires','🫧','Les échanges d’O₂ et de CO₂ entre l’air et le sang se réalisent à travers une paroi fine.','La diffusion dépend des gradients de pression partielle.']]}
}
};
const labels={ar:{back:'العودة إلى مساحة التلميذ',title:'مختبر وظائف الأعضاء',subtitle:'اكتشف مسار الغذاء وتبادل الغازات خطوة بخطوة.',digestive:'الجهاز الهضمي',respiratory:'الجهاز التنفسي',stage:'المرحلة',remember:'تذكّر:',journey:'مراحل الرحلة',choose:'اختر مرحلة لقراءة دورها، أو استخدم زري السابق والتالي.',prev:'السابق',next:'التالي',done:'اكتملت الرحلة',quizTitle:'اختبر فهمك',question:'السؤال',of:'من',score:'النقاط',correct:'إجابة صحيحة! أحسنت.',incorrect:'ليست الإجابة الصحيحة. حاول فهم التفسير.',nextQuestion:'السؤال التالي',finish:'عرض النتيجة',restart:'إعادة الاختبار',result:'نتيجتك',outOf:'من'},fr:{back:'Retour à l’espace élève',title:'Laboratoire de physiologie',subtitle:'Découvrez le trajet des aliments et les échanges gazeux étape par étape.',digestive:'Appareil digestif',respiratory:'Appareil respiratoire',stage:'Étape',remember:'À retenir :',journey:'Étapes du parcours',choose:'Choisissez une étape ou utilisez les boutons précédent et suivant.',prev:'Précédent',next:'Suivant',done:'Parcours terminé',quizTitle:'Vérifiez vos acquis',question:'Question',of:'sur',score:'Score',correct:'Bonne réponse ! Bravo.',incorrect:'Ce n’est pas la bonne réponse. Lisez l’explication.',nextQuestion:'Question suivante',finish:'Voir le résultat',restart:'Recommencer',result:'Votre résultat',outOf:'sur'}};
let lang='ar',system='digestive',index=0,quizIndex=0,quizScore=0,quizAnswered=false;
const $=id=>document.getElementById(id);
function t(k){return labels[lang][k]}
function render(){
 const stages=data[lang][system].stages, current=stages[index],pct=Math.round((index+1)/stages.length*100);
 document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
 document.querySelectorAll('[data-t]').forEach(el=>el.textContent=t(el.dataset.t));
 document.querySelectorAll('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang)));
 document.querySelectorAll('[data-system]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.system===system)));
 $('stage-count').textContent=(index+1)+' / '+stages.length;$('organ-icon').textContent=current[1];$('organ-title').textContent=current[0];$('organ-description').textContent=current[2];$('organ-fact').textContent=current[3];
 $('progress-fill').style.width=pct+'%';$('progress').setAttribute('aria-valuenow',String(pct));
 $('prev').disabled=index===0;$('next').disabled=index===stages.length-1;
 $('steps').replaceChildren(...stages.map((s,i)=>{const b=document.createElement('button');b.type='button';b.className='step';b.setAttribute('aria-current',i===index?'step':'false');const n=document.createElement('span');n.textContent=String(i+1);const label=document.createElement('strong');label.textContent=s[0];b.append(n,label);b.addEventListener('click',()=>{index=i;render()});return b}));
 renderQuiz();
}
const quizData={
 ar:{
  digestive:[
   {q:'أين تبدأ عملية الهضم؟',o:['في الفم','في المعدة','في الأمعاء الغليظة'],a:0,e:'يبدأ الهضم في الفم بفضل المضغ واللعاب.'},
   {q:'أين يتم امتصاص معظم المغذيات؟',o:['في المريء','في الأمعاء الدقيقة','في المعدة'],a:1,e:'تسمح الزغابات المعوية بامتصاص معظم المغذيات.'},
   {q:'ما الحركة التي تدفع الطعام في المريء؟',o:['الانتشار','الترشيح','الحركة الدودية'],a:2,e:'تدفع تقلصات العضلات المتتابعة اللقمة نحو المعدة.'}
  ],
  respiratory:[
   {q:'أين يحدث التبادل الغازي بين الهواء والدم؟',o:['في القصبة الهوائية','في الحويصلات الهوائية','في الأنف'],a:1,e:'تتميز الحويصلات بجدار رقيق يسهّل تبادل الغازات.'},
   {q:'في أي اتجاه ينتقل الأكسجين أثناء التبادل الغازي؟',o:['من هواء الحويصلات إلى الدم','من الدم إلى هواء الحويصلات','من المعدة إلى الدم'],a:0,e:'ينتقل الأكسجين من الهواء السنخي إلى الدم وفق تدرج الضغط الجزئي.'},
   {q:'ما دور المخاط والأهداب في المسالك التنفسية؟',o:['هضم الغذاء','ضخ الدم','احتجاز الجسيمات والمساعدة على طردها'],a:2,e:'يحتجز المخاط الجسيمات، وتساعد الأهداب على تحريك المخاط.'}
  ]
 },
 fr:{
  digestive:[
   {q:'Où commence la digestion ?',o:['Dans la bouche','Dans l’estomac','Dans le gros intestin'],a:0,e:'La digestion commence dans la bouche grâce à la mastication et à la salive.'},
   {q:'Où la majorité des nutriments est-elle absorbée ?',o:['Dans l’œsophage','Dans l’intestin grêle','Dans l’estomac'],a:1,e:'Les villosités intestinales permettent l’absorption de la majorité des nutriments.'},
   {q:'Quel mouvement fait avancer les aliments dans l’œsophage ?',o:['La diffusion','La filtration','Le péristaltisme'],a:2,e:'Les contractions musculaires successives propulsent le bol alimentaire.'}
  ],
  respiratory:[
   {q:'Où ont lieu les échanges gazeux entre l’air et le sang ?',o:['Dans la trachée','Dans les alvéoles pulmonaires','Dans le nez'],a:1,e:'La paroi fine des alvéoles facilite les échanges gazeux.'},
   {q:'Dans quel sens l’oxygène diffuse-t-il ?',o:['De l’air alvéolaire vers le sang','Du sang vers l’air alvéolaire','De l’estomac vers le sang'],a:0,e:'L’oxygène diffuse de l’air alvéolaire vers le sang selon le gradient de pression partielle.'},
   {q:'Quel est le rôle du mucus et des cils ?',o:['Digérer les aliments','Pomper le sang','Piéger et évacuer des particules'],a:2,e:'Le mucus piège des particules et les cils contribuent à déplacer le mucus.'}
  ]
 }
};
function renderQuiz(){
 const questions=quizData[lang][system],q=questions[quizIndex];
 const options=$('quiz-options');options.replaceChildren();
 $('quiz-title').textContent=t('quizTitle');
 $('quiz-score').textContent=t('score')+': '+quizScore;
 if(!q){
  $('quiz-progress').textContent=t('result');
  $('quiz-question').textContent=t('result')+': '+quizScore+' '+t('outOf')+' '+questions.length;
  $('quiz-feedback').textContent=lang==='ar'?'يمكنك إعادة الاختبار لتثبيت المعلومات.':'Vous pouvez recommencer pour consolider vos connaissances.';
  $('quiz-next').textContent=t('restart');$('quiz-next').disabled=false;
  return;
 }
 $('quiz-progress').textContent=t('question')+' '+(quizIndex+1)+' '+t('of')+' '+questions.length;
 $('quiz-question').textContent=q.q;
 q.o.forEach((choice,i)=>{
  const b=document.createElement('button');b.type='button';b.className='quiz-option';b.textContent=choice;
  b.addEventListener('click',()=>{
   if(quizAnswered)return;quizAnswered=true;
   const correct=i===q.a;if(correct)quizScore++;
   Array.from(options.children).forEach((item,n)=>{item.disabled=true;if(n===q.a)item.classList.add('correct');else if(n===i)item.classList.add('wrong')});
   $('quiz-feedback').textContent=(correct?t('correct'):t('incorrect'))+' '+q.e;
   $('quiz-score').textContent=t('score')+': '+quizScore;
   $('quiz-next').disabled=false;
  });
  options.append(b);
 });
 $('quiz-feedback').textContent='';
 $('quiz-next').textContent=quizIndex===questions.length-1?t('finish'):t('nextQuestion');
 $('quiz-next').disabled=true;
}

document.querySelectorAll('[data-lang]').forEach(b=>b.addEventListener('click',()=>{lang=b.dataset.lang;quizIndex=0;quizScore=0;quizAnswered=false;render()}));
document.querySelectorAll('[data-system]').forEach(b=>b.addEventListener('click',()=>{system=b.dataset.system;index=0;quizIndex=0;quizScore=0;quizAnswered=false;render()}));
$('quiz-next').addEventListener('click',()=>{
 const questions=quizData[lang][system];
 if(quizIndex>=questions.length){quizIndex=0;quizScore=0;}else if(quizIndex<questions.length-1){quizIndex++;}else{quizIndex=questions.length;}
 quizAnswered=false;renderQuiz();
});
$('prev').addEventListener('click',()=>{if(index>0){index--;render()}});
$('next').addEventListener('click',()=>{const max=data[lang][system].stages.length-1;if(index<max){index++;render()}});
try{if(localStorage.getItem('gosvt-theme')==='dark')document.documentElement.classList.add('dark')}catch(_){}
render();
})();
