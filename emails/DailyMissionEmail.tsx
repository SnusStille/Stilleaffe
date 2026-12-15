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
  const calendarOwnerLabel =
    recipientRole === 'seller' ? 'Ditt arbetspass idag' : 'Säljare: Stille';
  const titleText = isTestSample
    ? 'Testutskick — så här ser morgonmejlet ut'
    : recipientRole === 'seller'
      ? 'God morgon — Daila 13–18 · 1 pinne innan 15:00'
      : 'Dagens riktning — Daila 13–18 · 1 pinne innan 15:00';

  return (
    <html lang="sv">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Label Lab — Projekt Rädda de som räddas kan</title>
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
        <div style={{ display: 'none', maxHeight: 0, overflow: 'hidden', opacity: 0 }}>
          Daila effektivt 13:00–18:00 · 1 pinne innan 15:00 · Allt annat är bara hämtemat.
        </div>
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
                                  LABEL LAB · PROJEKT RÄDDA DE SOM RÄDDAS KAN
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
                            <strong>Testutskick:</strong> Detta är en säker förhandsvisning av
                            morgonmejlet. Dagens riktiga utskick går ut kl 10:00 svensk tid.
                          </div>
                        </td>
                      </tr>
                    ) : null}

                    {/* Manifiesto: Projekt Rädda de som räddas kan */}
                    <tr>
                      <td style={{ padding: '24px 28px 16px 28px' }}>
                        <div
                          style={{
                            backgroundColor: '#080B10',
                            border: '1px solid rgba(85, 221, 224, 0.36)',
                            borderRadius: '12px',
                            padding: '20px',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '11px',
                              letterSpacing: '0.1em',
                              textTransform: 'uppercase',
                              color: '#55DDE0',
                              fontWeight: 700,
                              marginBottom: '8px',
                            }}
                          >
                            Projekt Rädda de som räddas kan
                          </div>
                          <div
                            style={{
                              fontSize: '20px',
                              lineHeight: '27px',
                              fontWeight: 700,
                              color: '#F2F7F8',
                              marginBottom: '8px',
                            }}
                          >
                            Glöm Julkalendern. Idag avgörs allt av tre saker.
                          </div>
                          <p
                            style={{
                              margin: 0,
                              fontSize: '14px',
                              lineHeight: '21px',
                              color: '#C7D3DA',
                            }}
                          >
                            Daila effektivt 13:00–18:00. En pinne innan 15:00. Allt annat är bara
                            hämtemat.
                          </p>
                        </div>
                      </td>
                    </tr>

                    {/* 01 & 02: Fokusområde + Dagens mål */}
                    <tr>
                      <td style={{ padding: '0 28px 12px 28px' }}>
                        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
                          <tbody>
                            <tr>
                              <td width="50%" style={{ paddingRight: '8px', verticalAlign: 'top' }}>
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
                                      letterSpacing: '0.08em',
                                      textTransform: 'uppercase',
                                      color: '#55DDE0',
                                      fontWeight: 700,
                                      marginBottom: '6px',
                                    }}
                                  >
                                    01 · Fokusområde
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '22px',
                                      fontWeight: 700,
                                      color: '#F2F7F8',
                                    }}
                                  >
                                    Daila
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '14px',
                                      fontWeight: 600,
                                      color: '#55DDE0',
                                      marginTop: '2px',
                                    }}
                                  >
                                    13:00–18:00
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '12px',
                                      lineHeight: '18px',
                                      color: '#91A0AA',
                                      marginTop: '8px',
                                    }}
                                  >
                                    Jobba Daila effektivt mellan 13 och 18 — inga sidospår, bara
                                    ren och fokuserad aktivitet.
                                  </div>
                                </div>
                              </td>
                              <td width="50%" style={{ paddingLeft: '8px', verticalAlign: 'top' }}>
                                <div
                                  style={{
                                    backgroundColor: '#080B10',
                                    border: '1px solid rgba(245, 198, 99, 0.36)',
                                    borderRadius: '12px',
                                    padding: '16px',
                                  }}
                                >
                                  <div
                                    style={{
                                      fontSize: '11px',
                                      letterSpacing: '0.08em',
                                      textTransform: 'uppercase',
                                      color: '#F5C663',
                                      fontWeight: 700,
                                      marginBottom: '6px',
                                    }}
                                  >
                                    02 · Dagens mål
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '22px',
                                      fontWeight: 700,
                                      color: '#F5C663',
                                    }}
                                  >
                                    1 pinne
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '14px',
                                      fontWeight: 600,
                                      color: '#F2F7F8',
                                      marginTop: '2px',
                                    }}
                                  >
                                    innan 15:00
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '12px',
                                      lineHeight: '18px',
                                      color: '#91A0AA',
                                      marginTop: '8px',
                                    }}
                                  >
                                    Minst en pinne före klockan 15:00. Fortsätt sedan i samma
                                    tempo passet ut.
                                  </div>
                                </div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>

                    {/* 03: Allt annat = hämtemat */}
                    <tr>
                      <td style={{ padding: '0 28px 12px 28px' }}>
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
                              letterSpacing: '0.08em',
                              textTransform: 'uppercase',
                              color: '#91A0AA',
                              fontWeight: 700,
                              marginBottom: '4px',
                            }}
                          >
                            03 · Allt annat
                          </div>
                          <div
                            style={{
                              fontSize: '16px',
                              fontWeight: 700,
                              color: '#F2F7F8',
                              marginBottom: '4px',
                            }}
                          >
                            Hämtemat
                          </div>
                          <p
                            style={{
                              margin: 0,
                              fontSize: '13px',
                              lineHeight: '20px',
                              color: '#C7D3DA',
                            }}
                          >
                            Allt annat är bara hämtemat — trevligt, men inget som räddar dagen.
                            Lägg det åt sidan och håll fokus på det som gör skillnad.
                          </p>
                        </div>
                      </td>
                    </tr>

                    {/* Dagens upplägg */}
                    <tr>
                      <td style={{ padding: '0 28px 12px 28px' }}>
                        <div
                          style={{
                            backgroundColor: '#080B10',
                            border: '1px solid #26343D',
                            borderRadius: '12px',
                            padding: '18px 20px',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '11px',
                              letterSpacing: '0.08em',
                              textTransform: 'uppercase',
                              color: '#55DDE0',
                              fontWeight: 700,
                              marginBottom: '10px',
                            }}
                          >
                            Dagens upplägg
                          </div>
                          <table
                            role="presentation"
                            width="100%"
                            cellPadding={0}
                            cellSpacing={0}
                          >
                            <tbody>
                              <tr>
                                <td
                                  width="112"
                                  style={{ verticalAlign: 'top', paddingBottom: '10px' }}
                                >
                                  <span
                                    style={{
                                      fontSize: '13px',
                                      fontWeight: 700,
                                      color: '#55DDE0',
                                    }}
                                  >
                                    13:00–15:00
                                  </span>
                                </td>
                                <td style={{ verticalAlign: 'top', paddingBottom: '10px' }}>
                                  <span
                                    style={{
                                      fontSize: '13.5px',
                                      lineHeight: '20px',
                                      color: '#F2F7F8',
                                    }}
                                  >
                                    <strong>Daila igång direkt.</strong> Målet: minst en pinne
                                    innan 15:00.
                                  </span>
                                </td>
                              </tr>
                              <tr>
                                <td width="112" style={{ verticalAlign: 'top' }}>
                                  <span
                                    style={{
                                      fontSize: '13px',
                                      fontWeight: 700,
                                      color: '#55DDE0',
                                    }}
                                  >
                                    15:00–18:00
                                  </span>
                                </td>
                                <td style={{ verticalAlign: 'top' }}>
                                  <span
                                    style={{
                                      fontSize: '13.5px',
                                      lineHeight: '20px',
                                      color: '#F2F7F8',
                                    }}
                                  >
                                    <strong>Daila i effektivt tempo.</strong> Fortsätt bygga hela
                                    vägen fram till 18.
                                  </span>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>

                    {/* Hämtemat: dagens lucka från Julkalendern */}
                    <tr>
                      <td style={{ padding: '0 28px 20px 28px' }}>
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
                              letterSpacing: '0.08em',
                              textTransform: 'uppercase',
                              color: '#91A0AA',
                              fontWeight: 700,
                              marginBottom: '6px',
                            }}
                          >
                            HÄMTEMAT · JULKALENDERN IDAG
                          </div>
                          <div
                            style={{
                              fontSize: '13px',
                              lineHeight: '20px',
                              color: '#C7D3DA',
                            }}
                          >
                            {`${calendarOwnerLabel} · ${mission.work_hours} h (${shiftWindow}) · ${mission.sales_target} avtal · Fokus: ${mission.focus_title}`}
                          </div>
                          <div
                            style={{
                              fontSize: '12px',
                              lineHeight: '18px',
                              color: '#91A0AA',
                              marginTop: '4px',
                            }}
                          >
                            {`Att tänka på idag: ${mission.concrete_action}`}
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
                          lineHeight: '17px',
                          color: '#91A0AA',
                          textAlign: 'center',
                        }}
                      >
                        Label Lab · Stilledev · Skickas automatiskt måndag–fredag kl 10:00 svensk
                        tid
                        <br />
                        Projekt Rädda de som räddas kan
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
