import { handle } from './api.ts'
import type { Database } from './api.ts'

// Standalone Worker entry for an API-only deployment with a D1 binding.
export default {
  async fetch(request:Request, env:{DB:Database,CLIENT_ORIGIN?:string}){
    if(new URL(request.url).pathname!=='/api/chess')return new Response('Not found',{status:404})
    return handle(request,env.DB,env.CLIENT_ORIGIN)
  }
}

