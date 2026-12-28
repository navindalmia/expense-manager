// Setup for visual/typed-names-system-category-and-emoji.yaml. A fresh user and group per
// run, so the categories, themes and labels the flow creates never reach the QA user's
// screens (and their baselines). Runs on the host, hence localhost, not 10.0.2.2.
var API = 'http://localhost:4000/api';

function post(path, data, token) {
  var headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  var response = http.post(API + path, { headers: headers, body: JSON.stringify(data) });
  if (!response.ok) throw new Error('POST ' + path + ' failed: ' + response.status + ' ' + response.body);
  return json(response.body).data;
}

output.email = 'maestro-names-' + Date.now() + '@test.com';
var session = post('/auth/signup', { email: output.email, password: 'Test1234!', name: 'Maestro Names' });
output.token = session.token;
post('/groups', { name: 'Maestro Names Group', currency: 'GBP' }, output.token);
