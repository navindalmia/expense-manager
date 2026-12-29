import type { NextFunction, Request, Response } from 'express';
import { clientIpDiagnostics } from '../clientIpDiagnostics';

function makeReq(headers: Record<string, string | string[]> = {}): Request {
  return {
    path: '/login',
    ip: '1.2.3.4',
    ips: ['1.2.3.4', '5.6.7.8'],
    headers: { ...headers },
    body: { email: 'secret@example.com', password: 'hunter2' },
    app: { get: (k: string): unknown => (k === 'trust proxy' ? 2 : undefined) },
    socket: { remoteAddress: '10.0.0.1' },
  } as unknown as Request;
}

describe('clientIpDiagnostics', () => {
  const original = process.env.LOG_CLIENT_IP_DIAGNOSTICS;
  let spy: jest.SpyInstance;
  const res = {} as Response;

  beforeEach(() => {
    spy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => {
    spy.mockRestore();
    if (original === undefined) delete process.env.LOG_CLIENT_IP_DIAGNOSTICS;
    else process.env.LOG_CLIENT_IP_DIAGNOSTICS = original;
  });

  it('should log one line with the IP fields when flag is true', () => {
    process.env.LOG_CLIENT_IP_DIAGNOSTICS = 'true';
    const next: NextFunction = jest.fn();
    clientIpDiagnostics(
      makeReq({ 'x-forwarded-for': '9.9.9.9, 1.2.3.4', 'cf-connecting-ip': '9.9.9.9', 'x-real-ip': '1.2.3.4' }),
      res,
      next,
    );
    expect(spy).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(spy.mock.calls[0][1] as string);
    expect(payload).toMatchObject({
      ip: '1.2.3.4',
      ips: ['1.2.3.4', '5.6.7.8'],
      xForwardedFor: '9.9.9.9, 1.2.3.4',
      cfConnectingIp: '9.9.9.9',
      xRealIp: '1.2.3.4',
      trustProxy: 2,
      remoteAddress: '10.0.0.1',
    });
    expect(next).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, 'false', '1', 'TRUE'])('should not log when flag is %s', (value) => {
    if (value === undefined) delete process.env.LOG_CLIENT_IP_DIAGNOSTICS;
    else process.env.LOG_CLIENT_IP_DIAGNOSTICS = value;
    const next: NextFunction = jest.fn();
    clientIpDiagnostics(makeReq(), res, next);
    expect(spy).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('should never include body, authorization or cookie data', () => {
    process.env.LOG_CLIENT_IP_DIAGNOSTICS = 'true';
    clientIpDiagnostics(
      makeReq({ authorization: 'Bearer tok123', cookie: 'sid=abc' }),
      res,
      jest.fn(),
    );
    const out = JSON.stringify(spy.mock.calls);
    expect(out).not.toMatch(/hunter2|secret@example|tok123|sid=abc|authorization|cookie/i);
  });

  it('should truncate header values to 200 chars', () => {
    process.env.LOG_CLIENT_IP_DIAGNOSTICS = 'true';
    clientIpDiagnostics(makeReq({ 'x-forwarded-for': 'a'.repeat(500) }), res, jest.fn());
    const payload = JSON.parse(spy.mock.calls[0][1] as string);
    expect(payload.xForwardedFor).toHaveLength(200);
  });
});
