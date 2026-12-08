# AI tests (stand-in model, no keys, no network)

Run from anywhere with the backend's Python (it needs fastapi, plus langgraph and langchain for the worker):

    python backend/tests_ai/test_flow.py     # one Watch: body reading, Introspect, REelVIEW, cassette, Booth, Room line, worker idle stop
    python backend/tests_ai/test_reader.py   # a film with no scene map: OpenSubtitles file -> Film Reader -> map -> Introspect waits and resumes
    python backend/tests_ai/test_splice.py   # three people in one Splice: minute tracks, seat shifts, Splice lines
    python backend/tests_ai/measure.py       # memory of the server and the worker under uvicorn (port 8765)

The agents folder is found at ../ai/agents (repo) or ../ai-core/agents (project files), or set SCENAPSE_AGENTS.
SCENAPSE_AI_FAKE=1 is set by each test: the stand-in model gives fixed replies, so these test the plumbing, not the writing.

    python backend/tests_ai/test_extras.py   # Mixtapes, the pre-Watch call, and "an unchanged cassette is not written again"
