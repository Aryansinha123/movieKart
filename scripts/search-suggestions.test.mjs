import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSuggestionLoader, collectSuggestionResults, uniqueCreditCandidates, SEARCH_DEBOUNCE_MS } from "../lib/search-suggestions.mjs";

const sample = { movies: [{id: 1}], collections: [{id: 2}], songs: [{id: 3}], users: [{id: 4}], partial: false };

test("a navbar query produces one request and repeats/coincident home queries reuse it", async () => {
  const urls = [];
  const load = createSuggestionLoader(async url => {
    urls.push(url);
    await new Promise(r => setTimeout(r, 5));
    return Response.json(sample);
  });
  const responses = await Promise.all([load(" Batman "), load("Batman"), load("batman", "home")]);
  assert.deepEqual(responses, [sample, sample, sample]);
  assert.deepEqual(await load("BATMAN"), sample);
  assert.equal(urls.length, 1);
  assert.match(urls[0], /scope=all/);
  assert.deepEqual(await load("x"), {movies: [], collections: [], songs: [], users: []});
  assert.equal(urls.length, 1);
  assert.ok(SEARCH_DEBOUNCE_MS > 150);
});

test("home scope needs one request, failed and partial searches are retried", async () => {
  let calls = 0;
  const load = createSuggestionLoader(async url => {
    assert.match(url, /scope=home/);
    calls++;
    if (calls === 1) return Response.json({}, { status: 500 });
    if (calls === 2) return Response.json({...sample, partial: true});
    return Response.json(sample);
  });
  await assert.rejects(load("Batman", "home"));
  await load("Batman", "home");
  await load("Batman", "home");
  await load("Batman", "home");
  assert.equal(calls, 3);
});

test("one server aggregation retains independent result types and query parameters", async () => {
  const request = new Request("https://movie.test/api/search/suggestions?query=Batman", { headers: {"authorization": "Bearer demo"} });
  const mock = (param, payload) => async req => {
    assert.equal(new URL(req.url).searchParams.get(param), "Batman");
    assert.equal(req.headers.get("authorization"), "Bearer demo");
    return Response.json(payload);
  };
  const jobs = [
    ["movies", mock("query", sample.movies), "query", x => x],
    ["collections", mock("search", {collections: sample.collections}), "search", x => x.collections],
    ["songs", mock("query", {songs: sample.songs}), "query", x => x.songs],
    ["users", mock("q", {users: sample.users}), "q", x => x.users],
  ];
  assert.deepEqual(await collectSuggestionResults(request, "Batman", jobs), sample);
  jobs[2][1] = async () => Response.json({}, {status: 500});
  assert.deepEqual(await collectSuggestionResults(request, "Batman", jobs), {...sample, songs: [], partial: true});
});

test("character candidates preserve both search windows and deduplicate signed TV ids without conflating movies", () => {
  const movie = id => ({id, media_type: "movie"});
  const tv = id => ({id, media_type: "tv"});
  const initial = [tv(-5), movie(5), ...Array.from({length: 10}, (_, n) => movie(20+n))];
  const trending = [tv(5), movie(5), ...Array.from({length: 15}, (_, n) => movie(40+n))];
  const found = uniqueCreditCandidates(initial, trending);
  assert.equal(found.length, 23);
  assert.equal(found.filter(x => Math.abs(x.id) === 5).length, 2);
  assert.ok(found.some(x => x.id === 52));
  assert.ok(!found.some(x => x.id === 53));
});

test("both UI entrypoints use consolidated loader, and route retains all four category handlers", () => {
  const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
  for (const component of ["../components/navbar/MovieSearch.js", "../components/movie/SearchBar.js"]) {
    const code = read(component);
    assert.match(code, /loadSearchSuggestions\(query,/);
    assert.match(code, /if \(cancelled\) return/);
    assert.doesNotMatch(code, /fetch\(\x60\/api\/(movies\/search|curated-collections)/);
  }
  const route = read("../app/api/search/suggestions/route.js");
  for (const name of ["searchMovies", "searchCollections", "searchSongs", "searchUsers"]) assert.match(route, new RegExp(name));
  assert.match(read("../app/api/movies/search/route.js"), /-Math\.abs\(item\.id\)/);
});