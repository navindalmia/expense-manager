// What the server actually saved for the flow's user: no emoji, no second Food.
var API = 'http://localhost:4000/api';

function names(path) {
  var response = http.get(API + path, { headers: { Authorization: 'Bearer ' + output.token } });
  if (!response.ok) throw new Error('GET ' + path + ' failed: ' + response.status);
  return json(response.body).data.map(function (row) { return row.label || row.name; });
}

function expectSaved(path, expected) {
  var saved = names(path);
  if (saved.indexOf(expected) === -1) throw new Error(path + ' lacks "' + expected + '": ' + saved.join(', '));
  saved.forEach(function (name) {
    if (name.indexOf('🎾') !== -1) throw new Error(path + ' saved an emoji: ' + name);
  });
}

expectSaved('/categories', 'Padelcategory');
expectSaved('/themes', 'Renamedtheme');
expectSaved('/labels', 'Renamedlabel');

var food = names('/categories').filter(function (name) { return name.trim().toLowerCase() === 'food'; });
if (food.length !== 1) throw new Error('expected one Food category, got ' + food.length);
