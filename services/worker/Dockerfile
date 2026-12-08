FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /workspace

RUN addgroup --system irsspl && adduser --system --ingroup irsspl irsspl

COPY services/api/requirements.txt /workspace/services/api/requirements.txt
RUN pip install --upgrade pip && pip install -r /workspace/services/api/requirements.txt

COPY services/api/app /workspace/services/api/app
COPY services/worker /workspace/services/worker

RUN chown -R irsspl:irsspl /workspace
USER irsspl

CMD ["python", "/workspace/services/worker/worker.py", "--interval", "5"]
