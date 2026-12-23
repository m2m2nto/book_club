import type http from 'node:http';
import type { AddressInfo } from 'node:net';

import request from 'supertest';

// supertest listens on every address but connects to 127.0.0.1. On macOS
// another program can hold the same port on 127.0.0.1 and answer instead, which
// makes a random test fail now and then. Connect to the IPv6 address if we can.
const { Test } = request as unknown as {
  Test: {
    prototype: { serverAddress(app: http.Server, path: string): string };
  };
};
const original = Test.prototype.serverAddress;

Test.prototype.serverAddress = function (app, path) {
  const url = original.call(this, app, path);
  const { family } = app.address() as AddressInfo;
  return family === 'IPv6' ? url.replace('127.0.0.1', '[::1]') : url;
};
