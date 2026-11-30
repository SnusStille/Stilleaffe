import * as React from 'react';
import { formatShiftWindow, type StoredMissionRow } from '@/lib/mission';

export type DailyMissionEmailProps = {
  mission: StoredMissionRow;
  appUrl: string;
  recipientName?: string;
  recipientRole?: 'seller' | 'manager';
  isTestSample?: boolean;
};

const MONTHS_SV = [
  'januari',
  'februari',
  'mars',
  'april',
  'maj',
  'juni',
  'juli',
  'augusti',
  'september',
  'oktober',
  'november',
  'december',
];

const WEEKDAYS_SV = ['Söndag', 'Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag'];

function formatSwedishDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const wd = WEEKDAYS_SV[dt.getUTCDay()];
  const mon = MONTHS_SV[(m || 1) - 1] || '';
  return `${wd} ${d} ${mon} ${y}`;
}

export function DailyMissionEmail({
  mission,
  appUrl,
  recipientName = 'Andreen',
  recipientRole = 'manager',
  isTestSample = false,
}: DailyMissionEmailProps) {
  const shiftWindow = formatShiftWindow(mission.start_hour, mission.end_hour);
  const calendarLink = `${appUrl.replace(/\/$/, '')}/advent`;
  const dateLabel = formatSwedishDate(mission.mission_date);
  const titleText = isTestSample
    ? 'Testutskick — Så här ser dagens lucka ut'
    : recipientRole === 'seller'
      ? 'God morgon — dagens lucka i Julkalendern'
      : 'Dagens lucka i Julkalendern är öppen';

  return (
    <html lang="sv">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Label Lab — Dagens Julkalenderlucka</title>
      </head>
      <body
        style={{
          margin: 0,
          padding: 0,
          backgroundColor: '#080B10',
          color: '#F2F7F8',
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        }}
      >
        <table
          role="presentation"
          width="100%"
          cellPadding={0}
          cellSpacing={0}
          style={{ backgroundColor: '#080B10', padding: '32px 16px' }}
        >
          <tbody>
            <tr>
              <td align="center">
                <table
                  role="presentation"
                  width="600"
                  cellPadding={0}
                  cellSpacing={0}
                  style={{
                    maxWidth: '600px',
                    width: '100%',
                    backgroundColor: '#111820',
                    borderRadius: '16px',
                    border: '1px solid #26343D',
                    overflow: 'hidden',
                  }}
                >
                  <tbody>
                    {/* Header */}
                    <tr>
                      <td
                        style={{
                          padding: '24px 28px',
                          background:
                            'linear-gradient(135deg, rgba(85, 221, 224, 0.14), rgba(17, 24, 32, 0.96))',
                          borderBottom: '1px solid #26343D',
                        }}
                      >
                        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
                          <tbody>
                            <tr>
                              <td>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    fontSize: '11px',
                                    letterSpacing: '0.12em',
                                    textTransform: 'uppercase',
                                    color: '#55DDE0',
                                    fontWeight: 700,
                                  }}
                                >
                                  LABEL LAB · JULKALENDERN
                                </span>
                                <h1
                                  style={{
                                    margin: '8px 0 4px 0',
                                    fontSize: '22px',
                                    lineHeight: '28px',
                                    fontWeight: 700,
                                    color: '#F2F7F8',
                                  }}
                                >
                                  {titleText}
                                </h1>
                                <p
                                  style={{
                                    margin: 0,
                                    fontSize: '13px',
                                    color: '#91A0AA',
                                  }}
                                >
                                  {`Hej ${recipientName} · ${dateLabel} · Kl 10:00 (Stockholm)`}
                                </p>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>

                    {isTestSample ? (
                      <tr>
                        <td style={{ padding: '14px 28px 0 28px' }}>
                          <div
                            style={{
                              padding: '10px 14px',
                              borderRadius: '10px',
                              backgroundColor: 'rgba(245, 198, 99, 0.12)',
                              border: '1px solid rgba(245, 198, 99, 0.35)',
                              fontSize: '12px',
                              color: '#F5C663',
                            }}
                          >
                            <strong>Testutskick:</strong> Detta är en säker förhandsvisning. Dagens
                            riktiga lucka avslöjas automatiskt först kl 10:00 svensk tid.
                          </div>
                        </td>
                      </tr>
                    ) : null}

                    {/* 1 & 2: Arbetstid + Dagens säljmål */}
                    <tr>
                      <td style={{ padding: '24px 28px 16px 28px' }}>
                        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
                          <tbody>
                            <tr>
                              <td width="50%" style={{ paddingRight: '8px', verticalAlign: 'top' }}>
                                <div
                                  style={{
                                    backgroundColor: '#080B10',
                                    border: '1px solid #26343D',
                                    borderRadius: '12px',
                                    padding: '16px',
                                  }}
                                >
                                  <div
                                    style={{
                                      fontSize: '11px',
                                      textTransform: 'uppercase',
                                      letterSpacing: '0.08em',
                                      color: '#91A0AA',
                                      marginBottom: '6px',
                                    }}
                                  >
                                    {`Arbetstid (${mission.work_hours} h)`}
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '22px',
                                      fontWeight: 700,
                                      color: '#F2F7F8',
                                    }}
                                  >
                                    {shiftWindow}
                                  </div>
                                  <div style={{ fontSize: '12px', color: '#91A0AA', marginTop: '4px' }}>
                                    {recipientRole === 'seller' ? 'Ditt arbetspass idag' : 'Säljare: Stille'}
                                  </div>
                                </div>
                              </td>
                              <td width="50%" style={{ paddingLeft: '8px', verticalAlign: 'top' }}>
                                <div
                                  style={{
                                    backgroundColor: '#080B10',
                                    border: '1px solid rgba(85, 221, 224, 0.36)',
                                    borderRadius: '12px',
                                    padding: '16px',
                                  }}
                                >
                                  <div
                                    style={{
                                      fontSize: '11px',
                                      textTransform: 'uppercase',
                                      letterSpacing: '0.08em',
                                      color: '#55DDE0',
                                      marginBottom: '6px',
                                    }}
                                  >
                                    Dagens säljmål
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '22px',
                                      fontWeight: 700,
                                      color: '#55DDE0',
                                    }}
                                  >
                                    {`${mission.sales_target} avtal`}
                                  </div>
                                  <div style={{ fontSize: '12px', color: '#91A0AA', marginTop: '4px' }}>
                                    Måndag–fredag
                                  </div>
                                </div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>

                    {/* 3: Fokusområde + en konkret sak att tänka på idag */}
                    <tr>
                      <td style={{ padding: '0 28px 20px 28px' }}>
                        <div
                          style={{
                            backgroundColor: '#080B10',
                            border: '1px solid #26343D',
                            borderRadius: '12px',
                            padding: '20px',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '11px',
                              textTransform: 'uppercase',
                              letterSpacing: '0.08em',
                              color: '#55DDE0',
                              fontWeight: 700,
                              marginBottom: '6px',
                            }}
                          >
                            Fokusområde
                          </div>
                          <div
                            style={{
                              fontSize: '18px',
                              fontWeight: 700,
                              color: '#F2F7F8',
                              marginBottom: '8px',
                            }}
                          >
                            {mission.focus_title}
                          </div>
                          <p
                            style={{
                              margin: '0 0 14px 0',
                              fontSize: '14px',
                              lineHeight: '21px',
                              color: '#C7D3DA',
                            }}
                          >
                            {mission.focus_description}
                          </p>

                          <div
                            style={{
                              padding: '12px 14px',
                              borderRadius: '10px',
                              backgroundColor: 'rgba(85, 221, 224, 0.08)',
                              border: '1px solid rgba(85, 221, 224, 0.24)',
                            }}
                          >
                            <div
                              style={{
                                fontSize: '11px',
                                textTransform: 'uppercase',
                                letterSpacing: '0.08em',
                                color: '#55DDE0',
                                fontWeight: 700,
                                marginBottom: '4px',
                              }}
                            >
                              Att tänka på idag
                            </div>
                            <div style={{ fontSize: '14px', lineHeight: '20px', color: '#F2F7F8' }}>
                              {mission.concrete_action}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>

                    {/* CTA */}
                    <tr>
                      <td align="center" style={{ padding: '4px 28px 28px 28px' }}>
                        <a
                          href={calendarLink}
                          style={{
                            display: 'inline-block',
                            padding: '12px 24px',
                            backgroundColor: '#55DDE0',
                            color: '#061217',
                            fontSize: '14px',
                            fontWeight: 700,
                            textDecoration: 'none',
                            borderRadius: '10px',
                          }}
                        >
                          Öppna Julkalendern i Label Lab →
                        </a>
                      </td>
                    </tr>

                    {/* Footer */}
                    <tr>
                      <td
                        style={{
                          padding: '16px 28px',
                          backgroundColor: '#0A0F15',
                          borderTop: '1px solid #26343D',
                          fontSize: '11px',
                          color: '#91A0AA',
                          textAlign: 'center',
                        }}
                      >
                        Label Lab · Stilledev · Skickas automatiskt måndag–fredag kl 10:00 svensk tid
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}
