import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
// Executes the real SQL through SQLite; batches roll back as D1 transactions do.
export function createMockD1(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../../worker/migrations/0001_app_state.sql',import.meta.url),'utf8'));
 const mock={sqlite,queries:[],batches:[],failAt:null,afterBatch:null,beforeRead:null};
 mock.prepare=sql=>({sql,values:[],bind(...values){return {...this,values};},async all(){if(mock.beforeRead)mock.beforeRead(sql);mock.queries.push({sql,values:this.values});return {success:true,results:sqlite.prepare(sql).all(...this.values).map(row=>({...row}))};},async first(){const result=await this.all();return result.results[0]||null;},async run(){const result=sqlite.prepare(sql).run(...this.values);return {success:true,meta:{changes:Number(result.changes)}};}});
 mock.batch=async statements=>{
  mock.batches.push(statements.map(value=>({sql:value.sql,values:value.values})));sqlite.exec('BEGIN IMMEDIATE');const results=[];
  try{for(let i=0;i<statements.length;i++){if(mock.failAt===i)throw Error('Injected D1 batch failure');const statement=statements[i],result=sqlite.prepare(statement.sql).run(...statement.values);results.push({success:true,meta:{changes:Number(result.changes)}});}sqlite.exec('COMMIT');}catch(error){sqlite.exec('ROLLBACK');throw error;}
  if(mock.afterBatch)await mock.afterBatch();return results;
 };
 mock.close=()=>sqlite.close();return mock;
}
