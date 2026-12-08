const assert = require('node:assert/strict');
async function main() {
  const { managementClient } = await import('../scripts/travel-d1.mjs');
  const accountId = 'a'.repeat(32), databaseId = '11111111-2222-3333-4444-555555555555';
  const token = 'synthetic-management-token', calls = [];
  let result = { uuid: databaseId, name: 'emilie-travel-sync' }, status = 200;
  const client = managementClient({ accountId, databaseId }, token, async (url, options) => {
    calls.push({ url, options });
    return Response.json({ success: status === 200, result }, { status });
  });
  assert.equal((await client.metadata()).name, 'emilie-travel-sync');
  assert.ok(calls[0].url.endsWith('/d1/database/' + databaseId));
  assert.equal(calls[0].options.redirect, 'manual');
  result = { uuid: databaseId, name: 'prism-finance' };
  await assert.rejects(() => client.metadata(), /database_target_mismatch/);
  result = [{ success: true, results: [{ mode: 'prepared' }] }];
  assert.deepEqual(await client.query('SELECT mode WHERE trip=?', ['example']), [{ mode: 'prepared' }]);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { sql: 'SELECT mode WHERE trip=?', params: ['example'] });
  assert.deepEqual(await client.reader.prepare('SELECT mode').bind('example').all(), { success: true, results: [{ mode: 'prepared' }] });
  assert.throws(() => client.reader.batch(), /management_batch_not_supported/);
  result = [{ success: false, results: [] }];
  await assert.rejects(() => client.query('SELECT 1'), /invalid_query_response/);
  status = 403;
  await assert.rejects(() => client.metadata(), /d1_permission_required/);
  status = 200;
  result = [{ uuid: databaseId, name: 'emilie-travel-sync' }];
  assert.equal((await client.findOrCreate()).uuid, databaseId);
  result.push({ ...result[0] });
  await assert.rejects(() => client.findOrCreate(true), /ambiguous_database/);
  result = [];
  await assert.rejects(() => client.findOrCreate(), /travel_database_missing/);
  const createClient = managementClient({ accountId }, token, async (url, options) => {
    if (options.method === 'POST') {
      assert.deepEqual(JSON.parse(options.body), { name: 'emilie-travel-sync' });
      return Response.json({ success: true, result: { uuid: databaseId, name: 'emilie-travel-sync' } });
    }
    return Response.json({ success: true, result: [] });
  });
  assert.equal((await createClient.findOrCreate(true)).name, 'emilie-travel-sync');
  assert.throws(() => managementClient({ accountId: 'wrong' }, token), /invalid_target/);
  assert.throws(() => managementClient({ accountId }, 'bad'), /invalid_credential/);
  console.log('D1 management target, discovery, query, error and adapter checks passed. No network writes.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
