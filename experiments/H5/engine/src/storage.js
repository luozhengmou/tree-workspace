import {readFileSync,writeFileSync,renameSync,openSync,closeSync,unlinkSync,existsSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {head} from './delta.js'
export function atomic(file,value){
 const temp=file+'.'+randomUUID()+'.tmp'
 try{writeFileSync(temp,JSON.stringify(value,null,2),{mode:0o600,flag:'wx',flush:true});renameSync(temp,file)}
 finally{if(existsSync(temp))unlinkSync(temp)}
}
export function transact(file,base,make){
 const lock=file+'.lock',fd=openSync(lock,'wx',0o600)
 try{
  const d=JSON.parse(readFileSync(file,'utf8'))
  if(base!==head(d).version)throw Error('版本冲突')
  const result=make(d)
  if(result.ok&&result.changes.length)atomic(file,result.doc)
  return result
 }finally{closeSync(fd);unlinkSync(lock)}
}
