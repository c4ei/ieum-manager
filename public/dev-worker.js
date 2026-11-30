// Solidity 컴파일 워커: soljson(0.8.28)을 이 워커에서만 실행해 페이지가 멈추지 않게 한다.
/* global Module */
self.Module={};
importScripts('/vendor/soljson.js');

const ready=new Promise(resolve=>{
  if(self.Module.calledRun)resolve();else self.Module.onRuntimeInitialized=resolve;
});
let compile=null,reset=null;

self.onmessage=async({data})=>{
  const {id,sources,settings}=data||{};
  try{
    await ready;
    if(!compile){
      compile=self.Module.cwrap('solidity_compile','string',['string','number','number']);
      reset=self.Module._solidity_reset?self.Module.cwrap('solidity_reset',null,[]):()=>{};
    }
    const input={language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:200},evmVersion:'cancun',...settings,
      outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object','metadata']}}}};
    const output=JSON.parse(compile(JSON.stringify(input),0,0));
    reset();
    self.postMessage({id,ok:true,output});
  }catch(error){
    self.postMessage({id,ok:false,error:String(error?.message||error)});
  }
};
ready.then(()=>self.postMessage({ready:true,version:'0.8.28'}));
