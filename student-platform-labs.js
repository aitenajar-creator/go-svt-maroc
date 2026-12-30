/* Guided virtual experiments. Relative outputs are explicitly illustrative, not lab measurements. */
(function () {
  'use strict';
  const D = window.GoSVTPlatformDomain;
  const labs = [
    { id:'genetics', title:'مختبر الوراثة', subtitle:'ابنِ تزاوجًا، وتوقّع نسب الأنماط الوراثية.', topic:'genetics', color:'lilac', levels:['2BAC'], skill:'الاحتمال وتفسير النتائج', icon:'spark', stationId:'genetics-lab' },
    { id:'photosynthesis', title:'ورقة خضراء، تجربة حيّة', subtitle:'غيّر الإضاءة وCO₂ والحرارة، ثم قارن استجابة النموذج.', topic:'plant', color:'sage', levels:['1BAC'], skill:'عزل المتغيرات وقراءة المنحنى', icon:'leaf', stationId:'photosynthesis-lab' },
    { id:'soil', title:'ماذا تخفي التربة؟', subtitle:'قارن النفاذية والاحتفاظ بالماء في نموذج مبسّط.', topic:'earth', color:'sand', levels:['TC'], skill:'المقارنة وبناء الاستنتاج', icon:'flask' },
    { id:'enzyme', title:'مختبر الإنزيمات', subtitle:'غيّر الحرارة وpH وتركيز الركيزة، وقارن نشاط إنزيم افتراضي.', topic:'energy', color:'rose', levels:['2BAC'], skill:'قراءة منحنى النشاط وتفسير فقدانه', icon:'flask', stationId:'enzyme-factors-lab' },
    { id:'glycemia', title:'مختبر تنظيم تحلون الدم', subtitle:'غيّر التحلون والأنسولين والغلوكاغون ولاحظ أثر التوازن الهرموني في نموذج مبسّط.', topic:'energy', color:'sage', levels:['1BAC'], skill:'تفسير التنظيم الهرموني لتحلون الدم', icon:'flask' }
  ];
  const checks = {
    genetics: { prompt: 'في تزاوج Aa × Aa ضمن هذا النموذج، ما احتمال ظهور الصفة المتنحية؟', options: ['25%', '50%', '75%'], answer: 0, explanation: 'فرد aa واحد من أربعة أفراد = 25%.' },
    photosynthesis: { prompt: 'عند تثبيت الإضاءة وCO₂، أي درجة حرارة تقارب أفضل استجابة في النموذج؟', options: ['0 °C', '25 °C', '50 °C'], answer: 1, explanation: 'منحنى النموذج يبلغ ذروته قرب 25 °C ثم ينخفض فوقها.' },
    soil: { prompt: 'عند رفع نسبة الرمل من 0% إلى 100%، ماذا يحدث في النموذج؟', options: ['ترتفع النفاذية وينخفض الاحتفاظ', 'تنخفض النفاذية ويرتفع الاحتفاظ', 'يبقى المؤشران ثابتين'], answer: 0, explanation: 'في النموذج تزداد النفاذية مع الرمل وتنخفض قدرة الاحتفاظ بالماء.' },
    enzyme: { prompt: 'في هذا النموذج، ما أثر رفع درجة الحرارة من 37 °C إلى 60 °C على نشاط الإنزيم؟', options: ['يرتفع النشاط ويستمر في الارتفاع', 'ينخفض النشاط بسبب تبدل بنية الإنزيم', 'يبقى النشاط ثابتًا'], answer: 1, explanation: 'بعد الدرجة المثلى يتبدل شكل الإنزيم فينخفض نشاطه؛ المنحنى يعكس ذلك.' },
    glycemia: { prompt: 'إذا ارتفع مؤشر الأنسولين وانخفض مؤشر الغلوكاغون في هذا النموذج، فما الأثر المتوقع على تحلون الدم؟', options: ['يرتفع التحلون بعيدًا عن المجال الطبيعي', 'ينخفض التحلون نحو المجال الطبيعي', 'يبقى التحلون دون تغير'], answer: 1, explanation: 'الأنسولين يزيد دخول الغلوكوز إلى الخلايا وتخزينه، بينما يرفع الغلوكاغون إطلاقه؛ لذلك ينخفض التحلون عند غلبة الأنسولين.' }
  };
  function mount(root, id, existing, onRecord) {
    const lab = labs.find(x => x.id === id);
    if (!lab) throw new Error('التجربة غير موجودة.');
    let records = (existing || []).filter(x => x.resource_key === 'lab:' + id && x.payload && x.payload.parameters).slice(-30);
    let lastCheck = (existing || []).filter(x => x.resource_key === 'lab:' + id && x.payload && x.payload.source === 'guided-check' && x.payload.kind === 'understanding-check' && x.payload.lab === id && Number.isInteger(x.payload.selected)).slice(-1)[0] || null;
    let active = true, lastSignature = '', trial = null, checkRequest = 0;
    const initial = id === 'genetics' ? {mother:'Aa',father:'Aa'} : id === 'soil' ? {sand:50} : id === 'enzyme' ? {temperature:37,ph:7,substrate:60} : id === 'glycemia' ? {glucose:1.4,insulin:20,glucagon:20} : {light:55,co2:600,temperature:25};
    const values = {...initial};
    const control = (key,label,min,max,step,value,unit) => '<label for="sp-lab-'+key+'">'+label+'<b data-lab-value="'+key+'">'+value+' '+unit+'</b></label><input id="sp-lab-'+key+'" data-lab-control="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" aria-label="'+label+'">';
    const controls = id === 'genetics'
      ? '<label for="sp-lab-mother">النمط الوراثي للأصل الأول</label><select id="sp-lab-mother" data-lab-control="mother"><option>AA</option><option selected>Aa</option><option>aa</option></select><label for="sp-lab-father">النمط الوراثي للأصل الثاني</label><select id="sp-lab-father" data-lab-control="father"><option>AA</option><option selected>Aa</option><option>aa</option></select>'
      : id === 'soil' ? control('sand','نسبة الرمل في خليط افتراضي',0,100,5,50,'%')
      : id === 'enzyme' ? control('temperature','درجة الحرارة المفترضة',0,60,1,37,'°C')+control('ph','درجة الحموضة pH',0,14,1,7,'')+control('substrate','تركيز الركيزة النسبي',0,100,5,60,'%')
      : id === 'glycemia' ? control('glucose','تحلون الدم الابتدائي المفترض',0.4,2.2,0.1,1.4,'g/L')+control('insulin','مؤشر الأنسولين النسبي',0,100,5,20,'')+control('glucagon','مؤشر الغلوكاغون النسبي',0,100,5,20,'')
      : control('light','شدة الإضاءة النسبية',0,100,5,55,'')+control('co2','تركيز CO₂ المفترض',0,1200,50,600,'ppm')+control('temperature','درجة الحرارة المفترضة',0,50,1,25,'°C');
    const caveat = id==='genetics' ? 'نموذج لصفة واحدة بسيادة تامة وإخصاب عشوائي. الأليل A سائد وa متنحٍ؛ ليست كل الصفات تتبع هذا النموذج.' : id==='enzyme' ? 'نموذج توضيحي لنشاط إنزيمي نسبي: للحرارة درجة مثلى قرب 37 °C، ولـ pH درجة مثلى قرب 7، ويشبع النشاط تدريجيًا مع الركيزة. ليست قياسات مخبرية ولا تنطبق القيم نفسها على كل الإنزيمات.' : id==='glycemia' ? 'نموذج توضيحي لتنظيم تحلون الدم: الأنسولين يخفضه والغلوكاغون يرفعه ضمن مجال 0.4–2.2 g/L. ليست قياسات طبية ولا تُستخدم لأي استنتاج صحي.' : 'هذه محاكاة مفاهيمية مبسّطة؛ القيم الناتجة مؤشرات نسبية وليست قياسات مخبرية. تختلف الاستجابات الحقيقية حسب العينة والشروط.';
    root.innerHTML='<div class="sp-lab-layout"><div class="sp-lab-controls"><div class="sp-eyebrow">01 · ضع توقعًا ثم غيّر عاملًا</div>'+controls+'<p style="font-size:10px;color:#92a17c">قارن عدة حالات، مع تثبيت بقية الشروط حين تختبر أثر عامل واحد.</p><button type="button" class="sp-button primary" data-lab-record>سجّل هذه الحالة</button><p data-lab-status role="status" style="font-size:10px;color:#8a9b70"></p></div><div><div class="sp-lab-display" data-lab-display></div><p class="sp-lab-hypothesis">'+caveat+'</p></div></div><div class="sp-section-heading" style="margin-top:24px"><div><h3>02 · دفتر التجربة</h3><p>سجّل ثلاث حالات مختلفة على الأقل، ثم قارن النتائج.</p></div><button type="button" class="sp-text-link" data-lab-export>تصدير القياسات CSV</button></div><div class="sp-table-wrap" data-lab-table></div><div class="sp-suggestion" data-lab-conclusion></div>';
    function calculate() {
      if(id==='genetics') return D.cross(values.mother,values.father);
      if(id==='soil') return D.soil(values.sand);
      if(id==='enzyme') return {activity:D.enzyme(values.temperature,values.ph,values.substrate)};
      if(id==='glycemia') return {level:D.glycemia(values.glucose,values.insulin,values.glucagon)};
      return {rate:D.photosynthesis(values.light,values.co2,values.temperature)};
    }
    function boundedInt(value,min,max){const number=Number(value);return Number.isFinite(number)?Math.min(max,Math.max(min,Math.round(number))):null;}
    function boundedTenth(value,min,max){const number=Number(value);return Number.isFinite(number)?Math.round(Math.min(max,Math.max(min,number))*10)/10:null;}
    function signatureOf(parameters) {
      if(!parameters||typeof parameters!=='object'||Array.isArray(parameters))return null;
      if(id==='genetics'){const mother=String(parameters.mother||''),father=String(parameters.father||'');return ['AA','Aa','aa'].includes(mother)&&['AA','Aa','aa'].includes(father)?mother+'|'+father:null;}
      if(id==='soil'){const sand=boundedInt(parameters.sand,0,100);return sand===null?null:String(sand);}
      if(id==='enzyme'){const temperature=boundedInt(parameters.temperature,0,60),ph=boundedInt(parameters.ph,0,14),substrate=boundedInt(parameters.substrate,0,100);return temperature===null||ph===null||substrate===null?null:[temperature,ph,substrate].join('|');}
      if(id==='glycemia'){const glucose=boundedTenth(parameters.glucose,0.4,2.2),insulin=boundedInt(parameters.insulin,0,100),glucagon=boundedInt(parameters.glucagon,0,100);return glucose===null||insulin===null||glucagon===null?null:[glucose.toFixed(1),insulin,glucagon].join('|');}
      const light=boundedInt(parameters.light,0,100),co2=boundedInt(parameters.co2,0,1200),temperature=boundedInt(parameters.temperature,0,50);
      return light===null||co2===null||temperature===null?null:[light,co2,temperature].join('|');
    }
    function distinctSignatures() {
      return new Set(records.map(event=>signatureOf(event.payload&&event.payload.parameters)).filter(Boolean));
    }
    function draw() {
      trial=calculate();
      root.querySelectorAll('[data-lab-value]').forEach(el=>{const key=el.dataset.labValue;el.textContent=(key==='glucose'?Number(values[key]).toFixed(1):values[key])+(key==='glucose'?' g/L':key==='temperature'?' °C':key==='co2'?' ppm':key==='sand'||key==='substrate'?' %':'');});
      const display=root.querySelector('[data-lab-display]');
      if(id==='genetics') display.innerHTML='<div class="sp-punnett">'+trial.cells.map(x=>'<div class="'+(x==='aa'?'is-recessive':'')+'">'+x+'</div>').join('')+'</div><p style="font-size:11px;color:#8a9879;margin:14px 0 0">صفة سائدة: '+trial.dominant+'% · صفة متنحية: '+trial.recessive+'%</p>';
      else if(id==='soil') display.innerHTML='<svg viewBox="0 0 280 180" role="img" aria-label="مقارنة مؤشري النفاذية والاحتفاظ بالماء"><path d="M40 20v130h210" fill="none" stroke="#d5dfc5"/><rect x="74" y="'+(150-trial.infiltration*1.2)+'" width="54" height="'+trial.infiltration*1.2+'" rx="6" fill="#c2b58a"/><rect x="160" y="'+(150-trial.retention*1.2)+'" width="54" height="'+trial.retention*1.2+'" rx="6" fill="#a7bb91"/><text x="101" y="173" text-anchor="middle" font-size="11" fill="#8c9879">النفاذية</text><text x="187" y="173" text-anchor="middle" font-size="11" fill="#8c9879">الاحتفاظ</text><text x="101" y="'+(140-trial.infiltration*1.2)+'" text-anchor="middle" font-size="14" fill="#897a52">'+trial.infiltration+'</text><text x="187" y="'+(140-trial.retention*1.2)+'" text-anchor="middle" font-size="14" fill="#71895a">'+trial.retention+'</text></svg><small class="sp-lab-unit">مؤشرات نسبية في النموذج، لا نسب مقاسة للماء</small>';
      else if(id==='enzyme') {
        const points=Array.from({length:25},(_,i)=>[25+(i*2.5)*235/60,145-D.enzyme(i*2.5,values.ph,values.substrate)]);
        const x=25+Number(values.temperature)*235/60;
        display.innerHTML='<svg viewBox="0 0 275 175" role="img" aria-label="منحنى نشاط الإنزيم حسب درجة الحرارة عند pH والركيزة الحاليين"><path d="M25 20v125h235" fill="none" stroke="#dce5cf"/><path d="'+points.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ')+'" fill="none" stroke="#7b9d57" stroke-width="3"/><circle cx="'+x.toFixed(1)+'" cy="'+(145-trial.activity)+'" r="5" fill="#497237" stroke="#fff" stroke-width="2"/><text x="140" y="170" text-anchor="middle" font-size="10" fill="#8a9978">درجة الحرارة (°C) عند pH الحالي والركيزة الحالية</text></svg><div class="sp-lab-value">'+trial.activity+'</div><small class="sp-lab-unit">نشاط نسبي من 100</small>';
      }
      else if(id==='glycemia') {
        const x=25+(trial.level-0.4)/1.8*235;
        const levelLabel=trial.level<0.7?'انخفاض':trial.level<=1.1?'مجال طبيعي':'ارتفاع';
        display.innerHTML='<svg viewBox="0 0 275 175" role="img" aria-label="تحلون الدم بعد ساعتين في النموذج مع المجال الطبيعي 0.70 إلى 1.10"><path d="M25 120h235" fill="none" stroke="#dce5cf"/><rect x="64" y="55" width="52" height="40" rx="8" fill="#e6f0dd"/><text x="90" y="48" text-anchor="middle" font-size="10" fill="#8a9978">0.70–1.10</text><circle cx="'+x.toFixed(1)+'" cy="75" r="6" fill="#497237" stroke="#fff" stroke-width="2"/><text x="25" y="140" text-anchor="middle" font-size="10" fill="#8a9978">0.4</text><text x="260" y="140" text-anchor="middle" font-size="10" fill="#8a9978">2.2</text><text x="140" y="165" text-anchor="middle" font-size="10" fill="#8a9978">تحلون الدم بعد ساعتين (g/L)</text></svg><div class="sp-lab-value">'+trial.level.toFixed(2)+'</div><small class="sp-lab-unit">g/L · '+levelLabel+' (مجال النموذج 0.70–1.10)</small>';
      }
      else {
        const points=Array.from({length:21},(_,i)=>[25+i*11,145-D.photosynthesis(i*5,values.co2,values.temperature)]);
        display.innerHTML='<svg viewBox="0 0 275 175" role="img" aria-label="استجابة نموذج التركيب الضوئي لشدة الإضاءة"><path d="M25 20v125h235" fill="none" stroke="#dce5cf"/><path d="'+points.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' ')+'" fill="none" stroke="#7b9d57" stroke-width="3"/><circle cx="'+(25+Number(values.light)*2.2)+'" cy="'+(145-trial.rate)+'" r="5" fill="#497237" stroke="#fff" stroke-width="2"/><text x="140" y="170" text-anchor="middle" font-size="10" fill="#8a9978">شدة الإضاءة النسبية</text></svg><div class="sp-lab-value">'+trial.rate+'</div><small class="sp-lab-unit">مؤشر الاستجابة النسبية</small>';
      }
      const button=root.querySelector('[data-lab-record]');
      const signature=JSON.stringify(values);
      const duplicate=distinctSignatures().has(signatureOf(values));
      button.disabled=signature===lastSignature||duplicate;
      const status=root.querySelector('[data-lab-status]');
      if(duplicate&&signature!==lastSignature)status.textContent='هذه الحالة موجودة في الدفتر؛ غيّر أحد العوامل لتسجيل حالة مختلفة.';
      else if(!button.disabled)status.textContent='';
    }
    function row(event) {
      const p=event.payload&&event.payload.parameters||{};
      if(id==='genetics') {
        if(!['AA','Aa','aa'].includes(p.mother)||!['AA','Aa','aa'].includes(p.father))return null;
        const result=D.cross(p.mother,p.father);return [p.mother+' × '+p.father,result.dominant+'%',result.recessive+'%'];
      }
      if(id==='soil'){const result=D.soil(p.sand);return [D.clamp(p.sand,0,100)+'%',result.infiltration,result.retention];}
      if(id==='enzyme'){
        const temperature=Number(p.temperature),ph=Number(p.ph),substrate=Number(p.substrate);
        if(![temperature,ph,substrate].every(Number.isFinite))return null;
        return [D.clamp(temperature,0,60),D.clamp(ph,0,14),D.clamp(substrate,0,100),D.enzyme(temperature,ph,substrate)];
      }
      if(id==='glycemia'){
        const glucose=Number(p.glucose),insulin=Number(p.insulin),glucagon=Number(p.glucagon);
        if(![glucose,insulin,glucagon].every(Number.isFinite))return null;
        return [D.clamp(glucose,0.4,2.2).toFixed(1)+' g/L',D.clamp(insulin,0,100),D.clamp(glucagon,0,100),D.glycemia(glucose,insulin,glucagon).toFixed(2)];
      }
      return [D.clamp(p.light,0,100),D.clamp(p.co2,0,1200),D.clamp(p.temperature,0,50),D.photosynthesis(p.light,p.co2,p.temperature)];
    }
    const headers=id==='genetics'?['التزاوج','الصفة السائدة','الصفة المتنحية']:id==='soil'?['الرمل','مؤشر النفاذية','مؤشر الاحتفاظ']:id==='enzyme'?['الحرارة','pH','الركيزة','النشاط']:id==='glycemia'?['التحلون','الأنسولين','الغلوكاغون','التحلون بعد ساعتين']:['الإضاءة','CO₂ المفترض','الحرارة','الاستجابة'];
    function renderTable() {
      const rows=records.map(row).filter(Boolean);
      const distinctCount=distinctSignatures().size;
      root.querySelector('[data-lab-table]').innerHTML=rows.length?'<table class="sp-table"><thead><tr><th>الحالة</th>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(-10).map((x,i)=>'<tr><td>'+ (i+1)+'</td>'+x.map(v=>'<td>'+D.esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<div class="sp-empty"><p>غيّر أحد المتغيرات وسجّل أول حالة. لن نملأ الجدول بقياسات وهمية.</p></div>';
      root.querySelector('[data-lab-conclusion]').innerHTML='<strong>03 · ابنِ استنتاجك</strong>'+(distinctCount>=3?(id==='genetics'?'قارن نسب AA وAa وaa. هل تميّز بين النمط الوراثي والصفة الظاهرة؟ تحقّق من التزاوج Aa × Aa لتفسير النسبة 3:1.':id==='soil'?'أي الخليطين يعطي مؤشر نفاذية أكبر؟ لا تعمم أرقام النموذج على تربة حقيقية؛ فكّر أيضًا في البنية والمادة العضوية.':id==='enzyme'?'قارن الحالات التي غيّرت فيها عاملاً واحدًا فقط. لاحظ أن النشاط يبلغ ذروته قرب 37 °C وpH 7، وأن الحرارة المرتفعة جدًا أو pH المتطرف يخفضانه بشدة. اربط ذلك ببنية الإنزيم.':id==='glycemia'?'قارن حالات تغيّر فيها عامل واحد فقط. لاحظ أن ارتفاع الأنسولين يخفض التحلون، وأن ارتفاع الغلوكاغون يرفعه، وأن توازنهما يقارب المجال الطبيعي في النموذج. هذا تبسيط تعليمي وليس تشخيصًا طبيًا.':'قارن حالات تغيّر فيها عامل واحد فقط. لاحظ أن رفع الإضاءة لا يضمن ارتفاعًا مماثلًا عندما يصبح عامل آخر محدِّدًا.'):'لديك '+distinctCount+' من 3 حالات مختلفة؛ تحتاج إلى '+(3-distinctCount)+' حالة إضافية للمقارنة. اكتب تفسيرًا يميز بين النتيجة وافتراضات النموذج.');
    }
    function renderCheck(){
      const conclusion=root.querySelector('[data-lab-conclusion]');
      if(!conclusion)return;
      const existing=conclusion.querySelector('[data-lab-check]');
      if(existing)existing.remove();
      if(distinctSignatures().size<3)return;
      const check=checks[id];
      const selected=lastCheck&&lastCheck.payload?Number(lastCheck.payload.selected):-1;
      const hasSelection=Number.isInteger(selected)&&selected>=0&&selected<check.options.length;
      const feedback=hasSelection?((selected===check.answer?'إجابة صحيحة. ':'ليست الإجابة المتوقعة. ')+check.explanation):'';
      conclusion.insertAdjacentHTML('beforeend','<div class="sp-lab-check" data-lab-check style="margin-top:12px"><p><strong>04 · تحقّق من فهمك:</strong> '+check.prompt+'</p><div class="sp-toolbar">'+check.options.map((label,index)=>'<button type="button" class="sp-filter'+(hasSelection&&selected===index?' active':'')+'" data-lab-check-option="'+index+'" aria-pressed="'+(hasSelection&&selected===index)+'">'+label+'</button>').join('')+'</div><p data-lab-check-feedback role="status" style="font-size:10px;color:#8a9b70">'+feedback+'</p></div>');
    }
    async function record() {
      const button=root.querySelector('[data-lab-record]');button.disabled=true;
      try{
        const signature=JSON.stringify(values);
        if(signature===lastSignature)return;
        if(distinctSignatures().has(signatureOf(values))){if(active)root.querySelector('[data-lab-status]').textContent='هذه الحالة موجودة في الدفتر؛ غيّر أحد العوامل لتسجيل حالة مختلفة.';return;}
        const event=await onRecord({event_kind:'lab',resource_key:'lab:'+id,payload:{parameters:{...values},result:calculate(),model:'illustrative-v1'}});
        if(!active)return;
        records.push(event);lastSignature=signature;renderTable();renderCheck();notifyNotice(event);
        root.querySelector('[data-lab-status]').textContent='حُفظت الحالة في دفتر التجربة على هذا الجهاز. ('+distinctSignatures().size+' / 3 حالات مختلفة)';
      }catch(error){if(active)root.querySelector('[data-lab-status]').textContent=error.message||'تعذر حفظ الحالة.';}
      finally{if(active)button.disabled=JSON.stringify(values)===lastSignature||distinctSignatures().has(signatureOf(values));}
    }
    function notifyNotice(event){if(!event||!event.student_id)return;try{localStorage.setItem('gosvt-laboratory-notice',JSON.stringify({studentId:event.student_id,event:{id:event.id,student_id:event.student_id,event_kind:event.event_kind,resource_key:event.resource_key,payload:event.payload,occurred_at:event.occurred_at},savedAt:Date.now()}));}catch(_){}}
    function input(event){const key=event.target.dataset.labControl;if(!key)return;values[key]=id==='genetics'?event.target.value:Number(event.target.value);draw();}
    async function chooseCheck(option) {
      const check=checks[id],choice=Number(option.dataset.labCheckOption),feedback=root.querySelector('[data-lab-check-feedback]');
      if(!Number.isInteger(choice)||choice<0||choice>=check.options.length)return;
      const correct=choice===check.answer,ticket=++checkRequest;
      root.querySelectorAll('[data-lab-check-option]').forEach(button=>{button.classList.remove('active');button.setAttribute('aria-pressed','false');});
      option.classList.add('active');option.setAttribute('aria-pressed','true');
      if(feedback)feedback.textContent=(correct?'إجابة صحيحة. ':'ليست الإجابة المتوقعة. ')+check.explanation;
      if(lastCheck&&lastCheck.payload&&lastCheck.payload.selected===choice&&lastCheck.payload.correct===correct)return;
      try{
        const saved=await onRecord({event_kind:'lab',resource_key:'lab:'+id,payload:{lab:id,source:'guided-check',kind:'understanding-check',selected:choice,correct,model:'illustrative-check-v1'}});
        if(active&&ticket===checkRequest){lastCheck=saved;notifyNotice(saved);}
      }catch(error){if(active&&ticket===checkRequest&&feedback)feedback.textContent+=' تعذر حفظ النتيجة في سجلك.';}
    }
    function click(event){if(event.target.closest('[data-lab-record]'))record();if(event.target.closest('[data-lab-export]')){
      const rows=records.map(row).filter(Boolean);if(!rows.length){root.querySelector('[data-lab-status]').textContent='سجّل حالة أولًا.';return;}
      const csv=String.fromCodePoint(0xfeff)+[headers,...rows].map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='gosvt-'+id+'-trials.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }const option=event.target.closest('[data-lab-check-option]');if(option)chooseCheck(option);}
    root.addEventListener('input',input);root.addEventListener('change',input);root.addEventListener('click',click);draw();renderTable();renderCheck();
    return {dispose(){active=false;root.removeEventListener('input',input);root.removeEventListener('change',input);root.removeEventListener('click',click);}};
  }
  window.GoSVTPlatformLabs=Object.freeze({labs,mount});
})();
