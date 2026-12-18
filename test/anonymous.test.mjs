import test from 'node:test'
import assert from 'node:assert/strict'
import {dispatch} from '../api/mcp.mjs'
import {createStore} from '../api/project-store.mjs'
import {generateLayout} from '../public/layout.mjs'

test('anonymous MCP calls reach the store without authentication',async()=>{
  const previous=process.env.DATABASE_URL
  process.env.DATABASE_URL=''
  try{
    const response=dispatch({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'save_project',arguments:{project:generateLayout({width:12000,depth:9000}),expectedRevision:0}}})
    assert.equal(response.error,undefined)
    assert.equal((await response).result.content[0].text,'数据库尚未配置')
  }finally{
    if(previous===undefined)delete process.env.DATABASE_URL
    else process.env.DATABASE_URL=previous
  }
})

test('anonymous project store persists and loads the shared owner',async()=>{
  let owner,id,revision,snapshot
  const sql=async(strings,...values)=>{
    if(strings.join('?').startsWith('INSERT')){
      ;[owner,id,revision,snapshot]=values
      return [{revision}]
    }
    ;[owner,id]=values
    assert.equal(owner,'anonymous')
    return [{revision,snapshot:JSON.parse(snapshot)}]
  }
  const store=createStore(sql)
  const project=generateLayout({width:12000,depth:9000})
  const saved=await store.save('anonymous',project,0)
  assert.equal(saved.revision,1)
  assert.equal(owner,'anonymous')
  const loaded=await store.load('anonymous',project.id)
  assert.equal(loaded.persistedRevision,1)
  assert.equal(loaded.id,project.id)
})
