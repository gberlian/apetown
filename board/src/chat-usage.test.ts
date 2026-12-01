import { expect, test } from "bun:test";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readChatUsage, UsageAccumulator } from "./chat-usage.ts";
const now = new Date(2026, 10, 29, 12);
const today = new Date(2026, 10, 29, 9).toISOString();
const yesterday = new Date(2026, 10, 28, 23).toISOString();
const row = (id: string, timestamp: string, input: number, read: number, creation: number, output: number) => ({type:"assistant",timestamp,message:{id,role:"assistant",model:"claude-sonnet-4-6",content:[{type:"text",text:"hi"}],usage:{input_tokens:input,cache_read_input_tokens:read,cache_creation_input_tokens:creation,output_tokens:output}}});
const line = (r: object) => JSON.stringify(r) + "\n";
test("deduplicates stream snapshots and counts only today's calls", () => {
  const a = new UsageAccumulator();
  for (const r of [row("old",yesterday,100,200,300,400),row("a",today,10,100,20,3),row("a",today,10,100,20,9),row("b",today,5,200,30,7),row("a",today,10,100,20,8)]) a.add(r);
  expect(a.summary(now)).toEqual({contextTokens:235,model:"claude-sonnet-4-6",todayTokens:381});
});
test("missing usage does not reuse a previous context or publish incomplete total", () => {
  const a = new UsageAccumulator(); a.add(row("a",today,10,100,20,3));
  a.add({type:"assistant",timestamp:today,message:{id:"b",model:"claude-opus-4-6"}});
  expect(a.summary(now)).toEqual({contextTokens:null,model:"claude-opus-4-6",todayTokens:null});
});
test("polls complete appended records and refreshes at midnight", () => {
  const dir = mkdtempSync(join(tmpdir(),"chat-usage-")), f = join(dir,"session.jsonl");
  try {
    writeFileSync(f,line(row("a",today,10,100,20,3)));
    expect(readChatUsage(f,now).todayTokens).toBe(133);
    const next = line(row("a",today,10,100,20,9)); appendFileSync(f,next.slice(0,20));
    expect(readChatUsage(f,now).todayTokens).toBe(133);
    appendFileSync(f,next.slice(20)); expect(readChatUsage(f,now).todayTokens).toBe(139);
    expect(readChatUsage(f,new Date(2026,10,30,1)).todayTokens).toBe(0);
    writeFileSync(f, ""); expect(readChatUsage(f,now).contextTokens).toBeNull();
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test("sidechain and synthetic messages do not replace main context", () => {
  const a = new UsageAccumulator();
  a.add(row("main",today,10,100,20,9));
  a.add({...row("side",today,1,2,3,4),isSidechain:true});
  a.add({type:"assistant",timestamp:today,message:{id:"synthetic",model:"<synthetic>"}});
  expect(a.summary(now)).toEqual({contextTokens:130,model:"claude-sonnet-4-6",todayTokens:149});
});
test("partial snapshots, optional cache counters, missing IDs and missing output", () => {
  const a = new UsageAccumulator();
  expect(a.summary(now)).toEqual({contextTokens:null,model:null,todayTokens:null});
  a.add({type:"assistant",timestamp:today,message:{id:"a",model:"model-a",usage:{input_tokens:15}}});
  expect(a.summary(now)).toEqual({contextTokens:15,model:"model-a",todayTokens:null});
  a.add({type:"assistant",timestamp:today,message:{id:"a",usage:{output_tokens:5}}});
  expect(a.summary(now)).toEqual({contextTokens:15,model:"model-a",todayTokens:20});
  a.add({type:"assistant",timestamp:today,message:{model:"model-b",usage:{input_tokens:25,output_tokens:7}}});
  expect(a.summary(now)).toEqual({contextTokens:25,model:"model-b",todayTokens:null});
});
test("a streamed call spanning midnight belongs to its first recorded day", () => {
  const a = new UsageAccumulator();
  a.add(row("a",yesterday,10,100,20,3));
  a.add(row("a",today,10,100,20,9));
  a.add(row("b",today,1,2,3,4));
  expect(a.summary(now)).toEqual({contextTokens:6,model:"claude-sonnet-4-6",todayTokens:10});
});
test("replacement, different sessions and malformed records do not publish stale numbers", () => {
  const dir = mkdtempSync(join(tmpdir(),"chat-usage-replace-")), f = join(dir,"a.jsonl"), g = join(dir,"b.jsonl");
  try {
    writeFileSync(f,line(row("a",today,10,100,20,9)));
    writeFileSync(g,line(row("a",today,1,2,3,4)));
    expect(readChatUsage(f,now).todayTokens).toBe(139);
    expect(readChatUsage(g,now).todayTokens).toBe(10);
    // Rewrite the same path to a larger transcript: not an append.
    writeFileSync(f,line(row("b",today,1,2,3,4))+line(row("c",today,10,20,30,40)));
    expect(readChatUsage(f,now)).toEqual({contextTokens:60,model:"claude-sonnet-4-6",todayTokens:110});
    appendFileSync(f,"{broken json}\n");
    expect(readChatUsage(f,now)).toEqual({contextTokens:null,model:null,todayTokens:null});
    appendFileSync(f,line(row("d",today,2,3,4,5)));
    expect(readChatUsage(f,now)).toEqual({contextTokens:9,model:"claude-sonnet-4-6",todayTokens:null});
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
