const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../student-membrane-transport.js');

test('osmosis model conserves total water volume and keeps both compartments valid',()=>{
 const start=model.createState(100,250);
 const result=model.calculateStep(start);
 assert.equal(result.state.leftVolume+result.state.rightVolume,100);
 assert.ok(result.state.leftVolume>=5&&result.state.rightVolume>=5);
 assert.equal(result.state.step,1);
});

test('water moves toward the compartment with higher non-permeating solute concentration',()=>{
 const a=model.calculateStep(model.createState(100,250));
 assert.ok(a.transfer<0,'water should move from A to B toward the higher solute concentration');
 const b=model.calculateStep(model.createState(300,75));
 assert.ok(b.transfer>0,'water should move from B to A toward the higher solute concentration');
});

test('solute amount remains fixed while concentration changes with water volume',()=>{
 const start=model.createState(100,250);
 const before=model.concentrations(start);
 const after=model.calculateStep(start).state;
 assert.equal(after.leftSolute,start.leftSolute);
 assert.equal(after.rightSolute,start.rightSolute);
 assert.ok(model.concentrations(after).left<before.left);
 assert.ok(model.concentrations(after).right>before.right);
});

test('equal starting concentrations produce no net water transfer',()=>{
 const result=model.calculateStep(model.createState(150,150));
 assert.equal(result.transfer,0);
 assert.equal(result.equilibrium,true);
});

test('extreme concentration differences are bounded and cannot empty a compartment',()=>{
 const result=model.calculateStep(model.createState(50,400));
 assert.ok(Math.abs(result.transfer)<=2.5);
 assert.ok(result.state.leftVolume>=5&&result.state.rightVolume>=5);
});
