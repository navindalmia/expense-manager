// Setup for visual/manage-categories-*.yaml. A fresh user per run, so usage counts are all
// zero and the list is the same whatever other flows on the shard have created.
// Runs on the host, hence localhost, not 10.0.2.2.
var API = 'http://localhost:4000/api';

function post(path, data, token) {
  var headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  var response = http.post(API + path, { headers: headers, body: JSON.stringify(data) });
  if (!response.ok) throw new Error('POST ' + path + ' failed: ' + response.status + ' ' + response.body);
  return json(response.body).data;
}

output.email = 'maestro-categories-' + Date.now() + '@test.com';
var session = post('/auth/signup', { email: output.email, password: 'Test1234!', name: 'Maestro Categories' });
post('/categories', { label: 'QA Category' }, session.token);
