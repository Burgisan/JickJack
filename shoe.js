'use strict';
const crypto=require('crypto');
const SUITS=['♠','♥','♦','♣'];
const RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];

function createShuffledShoe(deckCount=6){
 if(!Number.isSafeInteger(deckCount)||deckCount<1||deckCount>8)throw new RangeError('deckCount must be an integer from 1 to 8');
 const cards=[];
 for(let d=0;d<deckCount;d++){
  for(const suit of SUITS)for(const rank of RANKS)cards.push({r:rank,s:suit,id:d+'-'+suit+'-'+rank});
 }
 // Fisher–Yates with Node's cryptographic, rejection-sampled randomInt.
 // randomInt(max) returns an unbiased integer in [0,max).
 for(let i=cards.length-1;i>0;i--){
  const j=crypto.randomInt(i+1);
  [cards[i],cards[j]]=[cards[j],cards[i]];
 }
 return cards;
}

function verifyShoe(cards,deckCount=6){
 if(!Array.isArray(cards)||cards.length!==deckCount*52)return false;
 const ids=new Set(cards.map(c=>c.id));
 if(ids.size!==cards.length)return false;
 const counts=new Map();
 for(const c of cards){
  if(!SUITS.includes(c.s)||!RANKS.includes(c.r))return false;
  const k=c.r+'|'+c.s;
  counts.set(k,(counts.get(k)||0)+1);
 }
 return counts.size===52&&[...counts.values()].every(n=>n===deckCount);
}

module.exports={createShuffledShoe,verifyShoe};
