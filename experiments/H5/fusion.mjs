import assert from 'node:assert/strict'
export const instruction='\n同一次回答还需完成阶段总结和文档更新。仅返回一个 JSON 对象，包含三个非空字符串字段。answer 是上面要求的正常回答（上面的字数限制仅约束此字段），summary 是阶段摘要（150 字以内，含决定、依赖、失效决定及待办），document 是将原文与本轮决定合并后的完整独立文档（250 字以内，保留精确数字、单位、有效规则和废止规则，排除旁题，不写代码）。下一阶段只读取 document。不要加 Markdown 或其他文字。'
export function decodeFused(text){
 const value=JSON.parse(text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''))
 assert.ok(value&&typeof value==='object'&&!Array.isArray(value))
 for(const k of ['answer','summary','document'])assert.ok(typeof value[k]==='string'&&value[k].trim(),'缺少字段 '+k)
 return Object.fromEntries(['answer','summary','document'].map(k=>[k,value[k].trim()]))
}
