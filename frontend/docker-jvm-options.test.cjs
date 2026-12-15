"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
test("Docker JVM stays within a conservative container memory budget",()=>{
 const docker=fs.readFileSync(require("node:path").join(__dirname,"..","Dockerfile"),"utf8");
 for(const option of ["-XX:MaxRAMPercentage=65.0","-XX:+UseSerialGC","-XX:+ExitOnOutOfMemoryError","-Xss512k"])
  assert.ok(docker.includes(option),"missing JVM option "+option);
});
