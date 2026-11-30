import * as React from 'react';
import { formatShiftWindow, type StoredMissionRow } from '@/lib/mission';
import { paceStatusMeta } from '@/lib/mission-pace';

export type DailyMissionEmailProps = {
  mission: StoredMissionRow;
  appUrl: string;
  recipientName?: string;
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
  isTestSample = false,
}: DailyMissionEmailProps) {
  const shiftWindow = formatShiftWindow(mission.start_hour, mission.end_hour);
  const paceMeta = paceStatusMeta(mission.pace_status);
  const missionLink = `${appUrl.replace(/\/$/, '')}/advent`;
  const dateLabel = formatSwedishDate(mission.mission_date);

  return (
    <html lang="sv">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Label Lab — Dagens Daily Mission</title>
      </head>
      <body
        style={{
          margin: 0,
          padding: 0,
          backgroundColor: '#080B10',
          color: '#F2F5F7',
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
                    border: '1px solid #1E293B',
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
                            'linear-gradient(135deg, rgba(85, 221, 224, 0.14), rgba(17, 24, 32, 0.95))',
                          borderBottom: '1px solid #1E293B',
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
                                  LABEL LAB · THE DAILY MISSION
                                </span>
                                <h1
                                  style={{
                                    margin: '8px 0 4px 0',
                                    fontSize: '22px',
                                    lineHeight: '28px',
                                    fontWeight: 700,
                                    color: '#F2F5F7',
                                  }}
                                >
                                  {isTestSample
                                    ? 'Testutskick — Så här ser Dagens Mission ut'
                                    : 'Dagens Daily Mission är låst & upplåst'}
                                </h1>
                                <p
                                  style={{
                                    margin: 0,
                                    fontSize: '13px',
                                    color: '#94A3B8',
                                  }}
                                >
                                  Hej {recipientName} · {dateLabel} · Kl 10:00 (Stockholm)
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
                            riktiga mission avslöjas automatiskt först kl 10:00 svensk tid.
                          </div>
                        </td>
                      </tr>
                    ) : null}

                    {/* KPI Cards */}
                    <tr>
                      <td style={{ padding: '24px 28px 16px 28px' }}>
                        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
                          <tbody>
                            <tr>
                              <td
                                width="50%"
                                style={{
                                  paddingRight: '8px',
                                  verticalAlign: 'top',
                                }}
                              >
                                <div
                                  style={{
                                    backgroundColor: '#0C1219',
                                    border: '1px solid #1E293B',
                                    borderRadius: '12px',
                                    padding: '16px',
                                  }}
                                >
                                  <div
                                    style={{
                                      fontSize: '11px',
                                      textTransform: 'uppercase',
                                      letterSpacing: '0.08em',
                                      color: '#94A3B8',
                                      marginBottom: '6px',
                                    }}
                                  >
                                    {`Arbetstid (${mission.work_hours} h)`}
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '22px',
                                      fontWeight: 700,
                                      color: '#F2F5F7',
                                    }}
                                  >
                                    {shiftWindow}
                                  </div>
                                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                                    Säljare: Stille
                                  </div>
                                </div>
                              </td>
                              <td
                                width="50%"
                                style={{
                                  paddingLeft: '8px',
                                  verticalAlign: 'top',
                                }}
                              >
                                <div
                                  style={{
                                    backgroundColor: '#0C1219',
                                    border: '1px solid rgba(85, 221, 224, 0.35)',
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
                                    Dagens sälj­mål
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
                                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                                    Status: {paceMeta.badge}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>

                    {/* Focus & Action */}
                    <tr>
                      <td style={{ padding: '0 28px 20px 28px' }}>
                        <div
                          style={{
                            backgroundColor: '#0C1219',
                            border: '1px solid #1E293B',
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
                            Dagens fokusområde
                          </div>
                          <div
                            style={{
                              fontSize: '18px',
                              fontWeight: 700,
                              color: '#F2F5F7',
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
                              color: '#CBD5E1',
                            }}
                          >
                            {mission.focus_description}
                          </p>

                          <div
                            style={{
                              padding: '12px 14px',
                              borderRadius: '10px',
                              backgroundColor: 'rgba(85, 221, 224, 0.08)',
                              border: '1px solid rgba(85, 221, 224, 0.22)',
                              marginBottom: '12px',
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
                              Konkret handling & utmaning
                            </div>
                            <div style={{ fontSize: '14px', lineHeight: '20px', color: '#F2F5F7' }}>
                              {mission.challenge_text}
                            </div>
                          </div>

                          {mission.pace_reason ? (
                            <p
                              style={{
                                margin: '0 0 10px 0',
                                fontSize: '13px',
                                lineHeight: '19px',
                                color: '#94A3B8',
                              }}
                            >
                              <strong style={{ color: '#CBD5E1' }}>Månadstakt:</strong>{' '}
                              {mission.pace_reason}
                            </p>
                          ) : null}

                          <p
                            style={{
                              margin: 0,
                              fontSize: '13px',
                              lineHeight: '19px',
                              fontStyle: 'italic',
                              color: '#94A3B8',
                            }}
                          >
                            “{mission.motivation_line}”
                          </p>
                        </div>
                      </td>
                    </tr>

                    {/* CTA */}
                    <tr>
                      <td align="center" style={{ padding: '4px 28px 28px 28px' }}>
                        <a
                          href={missionLink}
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
                          Öppna The Daily Mission i Label Lab →
                        </a>
                      </td>
                    </tr>

                    {/* Footer */}
                    <tr>
                      <td
                        style={{
                          padding: '16px 28px',
                          backgroundColor: '#0A0F15',
                          borderTop: '1px solid #1E293B',
                          fontSize: '11px',
                          color: '#64748B',
                          textAlign: 'center',
                        }}
                      >
                        Label Lab · Stilledev · Every day has a purpose · Skickas automatiskt
                        måndag–fredag kl 10:00 svensk tid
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
