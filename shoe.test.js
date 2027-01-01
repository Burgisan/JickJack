'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createShuffledShoe,verifyShoe}=require('./shoe');

test('six-deck shoe contains exactly 312 cards and six copies of every rank/suit',()=>{
 const shoe=createShuffledShoe(6);
 assert.equal(shoe.length,312);
 assert.equal(verifyShoe(shoe,6),true);
});

test('shoe rejects missing, duplicated, or malformed cards',()=>{
 const shoe=createShuffledShoe(6);
 assert.equal(verifyShoe(shoe.slice(1),6),false);
 const duplicate=shoe.slice();duplicate[0]=duplicate[1];
 assert.equal(verifyShoe(duplicate,6),false);
 const malformed=shoe.slice();malformed[0]={r:'X',s:'?',id:'bad'};
 assert.equal(verifyShoe(malformed,6),false);
});

test('shuffled shoes are permutations of the same six-deck composition',()=>{
 const a=createShuffledShoe(6),b=createShuffledShoe(6);
 assert.equal(verifyShoe(a,6),true);
 assert.equal(verifyShoe(b,6),true);
 assert.notDeepEqual(a.map(c=>c.id),b.map(c=>c.id));
});
