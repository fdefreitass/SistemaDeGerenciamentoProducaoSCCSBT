import test from 'node:test'
import assert from 'node:assert/strict'
import { batchIssue, durationFits, paddingNeeded } from '../src/lib/revoluxBatch.ts'
test('regressão: 66.07s original, corte 53s, vinheta 6.97s, total 60s',()=>{assert.equal(batchIssue([66.07],6.97,53,60),'');assert.ok(Math.abs(paddingNeeded(6.97,7)-0.03)<1e-8)})
test('vinheta curta além da tolerância continua bloqueada',()=>assert.match(batchIssue([66.07],6.8,53,60),/vinheta/))
test('original curto além da tolerância continua bloqueado',()=>assert.match(batchIssue([52.8],7,53,60),/vídeo 1/))
test('tolerância e fronteira inclusiva',()=>{assert.equal(durationFits(6.88,7),true);assert.equal(durationFits(6.879,7),false)})
test('lote sem mídias, sem vinheta, ou corte inválido',()=>{assert.ok(batchIssue([],7,53,60));assert.ok(batchIssue([66],null,53,60));assert.ok(batchIssue([66],7,60,60));assert.ok(batchIssue([66],7,NaN,60))})
test('não altera duração final quando vinheta longa',()=>{assert.equal(batchIssue([66],8,53,60),'');assert.equal(paddingNeeded(8,7),0)})
test('todos os arquivos do lote são validados',()=>assert.match(batchIssue([66,52],7,53,60),/vídeo 2/))
