'use strict';

const { NodeSDK } = require('@opentelemetry/sdk-node');
const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');
const { OTLPMetricExporter } = require('@opentelemetry/exporter-metrics-otlp-http');
const { OTLPLogExporter } = require('@opentelemetry/exporter-logs-otlp-http');
const { LoggerProvider, BatchLogRecordProcessor } = require('@opentelemetry/sdk-logs');
const { metrics } = require('@opentelemetry/api');
const { logs } = require('@opentelemetry/api-logs');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');

const serviceName = process.env.OTEL_SERVICE_NAME || 'devops-evaluacion-backend';

const headers = parseHeaders(process.env.OTEL_EXPORTER_OTLP_HEADERS);

function parseHeaders(raw) {
  if (!raw) return {};
  const result = {};
  raw.split(',').forEach((pair) => {
    const [key, ...rest] = pair.trim().split('=');
    if (key && rest.length) {
      result[key.trim()] = decodeURIComponent(rest.join('=').trim());
    }
  });
  return result;
}

const commonConfig = {
  url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
  headers,
};

const traceExporter = new OTLPTraceExporter({
  url: process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT || (commonConfig.url ? `${commonConfig.url}/traces` : undefined),
  headers,
});

const metricExporter = new OTLPMetricExporter({
  url: process.env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT || (commonConfig.url ? `${commonConfig.url}/metrics` : undefined),
  headers,
});

const logExporter = new OTLPLogExporter({
  url: process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT || (commonConfig.url ? `${commonConfig.url}/logs` : undefined),
  headers,
});

const loggerProvider = new LoggerProvider({
  resource: {
    attributes: {
      'service.name': serviceName,
      'service.version': process.env.npm_package_version || '1.0.0',
    },
  },
});
loggerProvider.addLogRecordProcessor(new BatchLogRecordProcessor(logExporter));
logs.setGlobalLoggerProvider(loggerProvider);

const sdk = new NodeSDK({
  serviceName,
  traceExporter,
  metricExporter,
  instrumentations: [
    getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-fs': { enabled: false },
    }),
  ],
});

function initObservability() {
  try {
    sdk.start();
    metrics.getMeterProvider();
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Failed to start OpenTelemetry SDK:', err.message);
  }
}

function shutdownObservability() {
  return sdk.shutdown().catch(() => {});
}

function getOtelLogger() {
  return logs.getLogger(serviceName);
}

module.exports = {
  initObservability,
  shutdownObservability,
  getOtelLogger,
  loggerProvider,
};
