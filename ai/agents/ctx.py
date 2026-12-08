"""Per-call data binding. The graphs read the Watch or the Rack through these, so two calls for two viewers never share data.
A value is bound for the current call only (contextvars; LangGraph copies the context into its nodes and tool threads)."""
from contextvars import ContextVar
class Bound:
    def __init__(s,name): s._v=ContextVar(name)
    def set(s,val): s._v.set(val)
    def cur(s):
        try: return s._v.get()
        except LookupError: raise RuntimeError(f'{s._v.name} is not bound for this call')
    def __getitem__(s,k): return s.cur()[k]
    def __iter__(s): return iter(s.cur())
    def __len__(s): return len(s.cur())
    def __contains__(s,k): return k in s.cur()
    def __getattr__(s,k): return getattr(s.cur(),k)
