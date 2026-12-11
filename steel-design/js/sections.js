/* Steel section library.
 * Hot-rolled I and channel sections: tabulated values as per IS 808 / SP 6(1)
 *   (h, b, tw, tf in mm; A cm2; Iz, Iy cm4; Zez, Zey cm3; w kg/m).
 * Angles, hollow sections (IS 4923), pipes (IS 1161/IS 806) and cold-formed
 *   purlin sections (IS 811 / IS 801) are computed from nominal dimensions.
 * All properties are stored internally in N-mm units (mm, mm2, mm4, mm3).
 * Verify against the current edition of IS 808:2021 / IS 4923:2017 before issue.
 */
(function (root) {
  'use strict';
  var STEEL_DENSITY = 7850; // kg/m3

  // name, w(kg/m), A(cm2), h, b, tf, tw, Iz(cm4), Iy(cm4), Zez(cm3), Zey(cm3)
  var ISMB = [
    ['ISMB 100', 11.5, 14.6, 100, 75, 7.2, 4.0, 257.5, 40.8, 51.5, 10.9],
    ['ISMB 125', 13.0, 16.6, 125, 75, 7.6, 4.4, 449.0, 43.7, 71.8, 11.7],
    ['ISMB 150', 14.9, 19.0, 150, 80, 7.6, 4.8, 726.4, 52.6, 96.9, 13.2],
    ['ISMB 175', 19.3, 24.6, 175, 90, 8.6, 5.5, 1272.0, 85.0, 145.4, 18.9],
    ['ISMB 200', 25.4, 32.3, 200, 100, 10.8, 5.7, 2235.4, 150.0, 223.5, 30.0],
    ['ISMB 225', 31.2, 39.7, 225, 110, 11.8, 6.5, 3441.8, 218.3, 305.9, 39.7],
    ['ISMB 250', 37.3, 47.5, 250, 125, 12.5, 6.9, 5131.6, 334.5, 410.5, 53.5],
    ['ISMB 300', 44.2, 56.3, 300, 140, 12.4, 7.5, 8603.6, 453.9, 573.6, 64.8],
    ['ISMB 350', 52.4, 66.7, 350, 140, 14.2, 8.1, 13630.3, 537.7, 778.9, 76.8],
    ['ISMB 400', 61.6, 78.5, 400, 140, 16.0, 8.9, 20458.4, 622.1, 1022.9, 88.9],
    ['ISMB 450', 72.4, 92.3, 450, 150, 17.4, 9.4, 30390.8, 834.0, 1350.7, 111.2],
    ['ISMB 500', 86.9, 110.7, 500, 180, 17.2, 10.2, 45218.3, 1369.8, 1808.7, 152.2],
    ['ISMB 550', 103.7, 132.1, 550, 190, 19.3, 11.2, 64893.6, 1833.8, 2359.8, 193.0],
    ['ISMB 600', 122.6, 156.2, 600, 210, 20.8, 12.0, 91813.0, 2651.0, 3060.4, 252.5]
  ];
  var ISWB = [
    ['ISWB 150', 17.0, 21.7, 150, 100, 7.0, 5.4, 839.1, 94.8, 111.9, 18.9],
    ['ISWB 175', 22.1, 28.1, 175, 125, 7.4, 5.8, 1509.8, 187.6, 172.5, 30.0],
    ['ISWB 200', 28.8, 36.7, 200, 140, 9.0, 6.1, 2624.5, 328.7, 262.5, 47.0],
    ['ISWB 225', 33.9, 43.2, 225, 150, 9.9, 6.4, 3920.7, 448.6, 348.5, 59.8],
    ['ISWB 250', 40.9, 52.1, 250, 200, 9.0, 6.7, 5943.1, 857.5, 475.4, 85.7],
    ['ISWB 300', 48.1, 61.3, 300, 200, 10.0, 7.4, 9821.6, 990.1, 654.8, 99.0],
    ['ISWB 350', 56.9, 72.5, 350, 200, 11.4, 8.0, 15521.7, 1175.9, 887.0, 117.6],
    ['ISWB 400', 66.7, 85.0, 400, 200, 13.0, 8.6, 23426.7, 1388.0, 1171.3, 138.8],
    ['ISWB 450', 79.4, 101.2, 450, 200, 15.4, 9.2, 35057.6, 1706.7, 1558.1, 170.7],
    ['ISWB 500', 95.2, 121.2, 500, 250, 14.7, 9.9, 52290.9, 2987.8, 2091.6, 239.0],
    ['ISWB 550', 112.5, 143.3, 550, 250, 17.6, 10.5, 74906.1, 3740.6, 2723.9, 299.2],
    ['ISWB 600', 133.7, 170.4, 600, 250, 21.3, 11.2, 106198.5, 4702.5, 3540.0, 376.2]
  ];
  var ISHB = [
    ['ISHB 150', 27.1, 34.5, 150, 150, 9.0, 5.4, 1456.0, 431.7, 194.1, 57.6],
    ['ISHB 200', 37.3, 47.5, 200, 200, 9.0, 6.1, 3608.4, 967.1, 360.8, 96.7],
    ['ISHB 225', 43.1, 54.9, 225, 225, 9.1, 6.5, 5279.5, 1353.8, 469.3, 120.3],
    ['ISHB 250', 51.0, 65.0, 250, 250, 9.7, 6.9, 7736.5, 1961.2, 618.9, 156.9],
    ['ISHB 300', 58.8, 74.9, 300, 250, 10.6, 7.6, 12545.2, 2193.6, 836.3, 175.5],
    ['ISHB 350', 67.4, 85.9, 350, 250, 11.6, 8.3, 19159.7, 2451.4, 1094.8, 196.1],
    ['ISHB 400', 77.4, 98.7, 400, 250, 12.7, 9.1, 28083.5, 2728.3, 1404.2, 218.3],
    ['ISHB 450', 87.2, 111.1, 450, 250, 13.7, 9.8, 39210.8, 2985.2, 1742.7, 238.8]
  ];
  // IS 808 light (ISLB) and junior (ISJB) beams – name, w, A, h, b, tf, tw, Iz, Iy (Ze computed)
  var ISLB = [
    ['ISLB 75', 6.1, 7.71, 75, 50, 5.0, 3.7, 72.7, 10.0], ['ISLB 100', 8.0, 10.21, 100, 50, 6.4, 4.0, 168.0, 12.7],
    ['ISLB 125', 11.9, 15.12, 125, 75, 6.5, 4.4, 406.8, 43.4], ['ISLB 150', 14.2, 18.08, 150, 80, 6.8, 4.8, 688.2, 55.2],
    ['ISLB 175', 16.7, 21.30, 175, 90, 6.9, 5.1, 1096.2, 79.6], ['ISLB 200', 19.8, 25.27, 200, 100, 7.3, 5.4, 1696.6, 115.4],
    ['ISLB 225', 23.5, 29.92, 225, 100, 8.6, 5.8, 2501.9, 112.7], ['ISLB 250', 27.9, 35.53, 250, 125, 8.2, 6.1, 3717.8, 193.4],
    ['ISLB 275', 33.0, 42.02, 275, 140, 8.8, 6.4, 5375.3, 287.0], ['ISLB 300', 37.7, 48.08, 300, 150, 9.4, 6.7, 7332.9, 376.2],
    ['ISLB 325', 43.1, 54.90, 325, 165, 9.8, 7.0, 9874.6, 510.8], ['ISLB 350', 49.5, 63.01, 350, 165, 11.4, 7.4, 13158.3, 631.9],
    ['ISLB 400', 56.9, 72.43, 400, 165, 12.5, 8.0, 19306.3, 716.4], ['ISLB 450', 65.3, 83.14, 450, 170, 13.4, 8.6, 27536.1, 853.0],
    ['ISLB 500', 75.0, 95.50, 500, 180, 14.1, 9.2, 38579.0, 1063.9], ['ISLB 550', 86.3, 109.97, 550, 190, 15.0, 9.9, 53161.6, 1335.1],
    ['ISLB 600', 99.5, 126.69, 600, 210, 15.5, 10.5, 72867.6, 1821.9]
  ];
  var ISJB = [
    ['ISJB 150', 7.1, 9.01, 150, 50, 4.6, 3.0, 322.1, 9.2], ['ISJB 175', 8.1, 10.28, 175, 50, 4.8, 3.2, 479.3, 9.7],
    ['ISJB 200', 9.9, 12.64, 200, 60, 5.0, 3.4, 780.7, 17.3], ['ISJB 225', 12.8, 16.28, 225, 80, 5.0, 3.7, 1308.5, 40.5]
  ];
  // IS 808 light (ISLC) and junior (ISJC) channels – name, w, A, h, b, tf, tw, Iz, Iy, cy(cm)
  var ISLC = [
    ['ISLC 75', 5.7, 7.26, 75, 40, 6.0, 3.7, 66.1, 11.5, 1.35], ['ISLC 100', 7.9, 10.02, 100, 50, 6.4, 4.0, 164.7, 24.8, 1.62],
    ['ISLC 125', 10.7, 13.67, 125, 65, 6.6, 4.4, 356.8, 57.2, 2.04], ['ISLC 150', 14.4, 18.36, 150, 75, 7.8, 4.8, 697.2, 103.2, 2.38],
    ['ISLC 175', 17.6, 22.40, 175, 75, 9.5, 5.1, 1148.4, 126.5, 2.40], ['ISLC 200', 20.6, 26.22, 200, 75, 10.8, 5.5, 1725.5, 146.9, 2.35],
    ['ISLC 225', 24.0, 30.53, 225, 90, 10.2, 5.8, 2547.9, 209.5, 2.46], ['ISLC 250', 28.0, 35.65, 250, 100, 10.7, 6.1, 3687.9, 298.4, 2.70],
    ['ISLC 300', 33.1, 42.11, 300, 100, 11.6, 6.7, 6047.9, 346.0, 2.55], ['ISLC 350', 38.8, 49.47, 350, 100, 12.5, 7.4, 9312.6, 394.6, 2.41],
    ['ISLC 400', 45.7, 58.25, 400, 100, 14.0, 8.0, 13989.5, 460.4, 2.36]
  ];
  var ISJC = [
    ['ISJC 100', 5.8, 7.41, 100, 45, 5.1, 3.0, 123.8, 14.9, 1.40], ['ISJC 125', 7.9, 10.07, 125, 50, 6.6, 3.0, 270.0, 25.7, 1.64],
    ['ISJC 150', 9.9, 12.67, 150, 55, 6.9, 3.6, 472.3, 37.9, 1.75], ['ISJC 175', 11.2, 14.27, 175, 60, 6.9, 3.6, 720.3, 51.6, 1.88],
    ['ISJC 200', 13.9, 17.71, 200, 70, 7.1, 4.1, 1161.2, 84.2, 2.20]
  ];
  // name, w, A, h, b, tf, tw, Iz, Iy, Zez, Zey, cy(cm)
  var ISMC = [
    ['ISMC 75', 6.8, 8.7, 75, 40, 7.3, 4.4, 76.0, 12.6, 20.3, 4.7, 1.31],
    ['ISMC 100', 9.2, 11.7, 100, 50, 7.5, 4.7, 186.7, 25.9, 37.3, 7.5, 1.53],
    ['ISMC 125', 12.7, 16.2, 125, 65, 8.1, 5.0, 416.4, 59.9, 66.6, 13.1, 1.94],
    ['ISMC 150', 16.4, 20.9, 150, 75, 9.0, 5.4, 779.4, 102.3, 103.9, 19.4, 2.20],
    ['ISMC 175', 19.1, 24.4, 175, 75, 10.2, 5.7, 1223.3, 121.0, 139.8, 23.0, 2.20],
    ['ISMC 200', 22.1, 28.2, 200, 75, 11.4, 6.1, 1819.3, 140.4, 181.9, 26.3, 2.17],
    ['ISMC 225', 25.9, 33.0, 225, 80, 12.4, 6.4, 2694.6, 187.2, 239.5, 32.8, 2.30],
    ['ISMC 250', 30.4, 38.7, 250, 80, 14.1, 7.1, 3816.8, 219.1, 305.3, 38.4, 2.30],
    ['ISMC 300', 35.8, 45.6, 300, 90, 13.6, 7.6, 6362.6, 310.8, 424.2, 46.8, 2.36],
    ['ISMC 350', 42.1, 53.7, 350, 100, 13.5, 8.1, 10008.0, 430.6, 571.9, 57.0, 2.44],
    ['ISMC 400', 49.4, 62.9, 400, 100, 15.3, 8.6, 15082.8, 504.8, 754.1, 66.9, 2.42]
  ];
  // Equal angles: leg a, thickness t (mm)
  // IS 808 equal angles (full range) – leg a, thickness t
  var ISA = [];
  [[20, [3, 4]], [25, [3, 4, 5]], [30, [3, 4, 5]], [35, [3, 4, 5, 6]], [40, [3, 4, 5, 6]], [45, [3, 4, 5, 6]], [50, [3, 4, 5, 6]], [55, [5, 6, 8]], [60, [5, 6, 8]],
    [65, [5, 6, 8]], [70, [5, 6, 8]], [75, [5, 6, 8, 10]], [80, [6, 8, 10]], [90, [6, 8, 10, 12]], [100, [6, 8, 10, 12]], [110, [8, 10, 12, 15]], [130, [8, 10, 12, 15]],
    [150, [10, 12, 15, 18]], [200, [12, 15, 18, 25]]].forEach(function (r) { r[1].forEach(function (t) { ISA.push([r[0], t]); }); });
  // IS 808 unequal angles – long leg a, short leg b, thickness t
  var ISUA = [];
  [[30, 20, [3, 4, 5]], [40, 25, [3, 4, 5, 6]], [45, 30, [3, 4, 5, 6]], [50, 30, [3, 4, 5, 6]], [60, 40, [5, 6, 8]], [65, 45, [5, 6, 8]], [70, 45, [5, 6, 8]],
    [75, 50, [5, 6, 8, 10]], [80, 50, [5, 6, 8, 10]], [90, 60, [6, 8, 10, 12]], [100, 65, [6, 8, 10]], [100, 75, [6, 8, 10, 12]], [125, 75, [6, 8, 10]],
    [125, 95, [6, 8, 10, 12]], [150, 75, [8, 10, 12]], [150, 115, [8, 10, 12, 16]], [200, 100, [10, 12, 16]], [200, 150, [10, 12, 16, 18]]].forEach(function (r) { r[2].forEach(function (t) { ISUA.push([r[0], r[1], t]); }); });
  // IS 4923 square & rectangular hollow sections: B, H, t
  var SHS = [[25,25,2.6],[32,32,3.2],[38,38,3.2],[49.5,49.5,3.6],[60,60,4.0],[72,72,4.8],
    [91.5,91.5,4.8],[113.5,113.5,4.8],[132,132,4.8],[150,150,6.0],[180,180,6.0],[220,220,8.0],[250,250,10.0]];
  var RHS = [[50,25,2.9],[66,33,2.9],[96,48,4.8],[122,61,4.8],[145,82,4.8],[172,92,4.8],
    [200,100,6.0],[240,120,6.0],[300,200,8.0]];
  // Pipes (CHS) D, t
  var CHS = [[33.7,3.2],[42.4,3.2],[48.3,4.0],[60.3,3.6],[76.1,3.6],[88.9,4.0],[114.3,4.5],
    [139.7,4.8],[165.1,4.8],[219.1,5.9]];
  // Cold-formed lipped Z and C purlins: h, b, lip, t
  var CFS = [[150,60,20,1.6],[150,60,20,2.0],[175,65,20,2.0],[200,60,20,2.0],[200,65,20,2.5],
    [250,75,20,2.5],[250,75,25,3.0],[300,75,25,3.0]];
  // Round bars for tension-only bracing / sag rods
  var RODS = [10, 12, 16, 20, 25, 28, 32];

  function wOf(Amm2) { return Amm2 * STEEL_DENSITY / 1e6; }
  function r1(x) { return Math.round(x * 100) / 100; }

  function fromTable(row, family, type) {
    var s = {
      name: row[0], family: family, type: type, w: row[1], A: row[2] * 100,
      h: row[3], b: row[4], tf: row[5], tw: row[6],
      Iz: row[7] * 1e4, Iy: row[8] * 1e4, Zez: row[9] * 1e3, Zey: row[10] * 1e3,
      rolled: true
    };
    var d = s.h - 2 * s.tf;
    if (type === 'C') {
      s.cy = row[11] * 10;
      s.Zpz = s.b * s.tf * (s.h - s.tf) + s.tw * d * d / 4;
      s.Zpy = 1.5 * s.Zey; // approx. for channels
      s.It = (2 * s.b * Math.pow(s.tf, 3) + d * Math.pow(s.tw, 3)) / 3;
    } else {
      s.Zpz = s.b * s.tf * (s.h - s.tf) + s.tw * d * d / 4;
      s.Zpy = s.tf * s.b * s.b / 2 + d * s.tw * s.tw / 4;
      s.It = (2 * s.b * Math.pow(s.tf, 3) + d * Math.pow(s.tw, 3)) / 3;
    }
    s.Iw = s.Iy * Math.pow(s.h - s.tf, 2) / 4;
    s.rz = Math.sqrt(s.Iz / s.A); s.ry = Math.sqrt(s.Iy / s.A);
    s.rmin = s.ry;
    s.perim = 2 * s.h + 4 * s.b - 2 * s.tw; // paint area per metre (mm)
    return s;
  }

  function angle(a, t) {
    var A = t * (2 * a - t);
    var c = (a * t * a / 2 + t * (a - t) * t / 2) / A; // from heel
    // Ixx about centroidal axis parallel to leg
    var I1 = a * Math.pow(t, 3) / 12 + a * t * Math.pow(t / 2 - c, 2);
    var I2 = t * Math.pow(a - t, 3) / 12 + t * (a - t) * Math.pow((a + t) / 2 - c, 2);
    var Ixx = I1 + I2;
    var Ixy = a * t * (a / 2 - c) * (t / 2 - c) + t * (a - t) * (t / 2 - c) * ((a + t) / 2 - c);
    var Iuu = Ixx + Math.abs(Ixy), Ivv = Ixx - Math.abs(Ixy);
    var s = {
      name: 'ISA ' + a + 'x' + a + 'x' + t, family: 'ISA', type: 'L', h: a, b: a, tf: t, tw: t, t: t,
      A: A, w: r1(wOf(A)), Iz: Ixx, Iy: Ixx, Iu: Iuu, Iv: Ivv, cy: c,
      Zez: Ixx / (a - c), Zey: Ixx / (a - c), It: 2 * a * Math.pow(t, 3) / 3
    };
    s.Zpz = 1.5 * s.Zez; s.Zpy = s.Zpz;
    s.rz = Math.sqrt(Ixx / A); s.ry = s.rz; s.rmin = Math.sqrt(Ivv / A);
    s.perim = 4 * a;
    return s;
  }

  /* tables that give I but not Z: compute Ze, cy-based Zey */
  function fromTableI(row, family, type) {
    var cy = type === 'C' ? row[9] : 0;
    var r2 = [row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7], row[8], row[7] / (row[3] / 20), type === 'C' ? row[8] / (row[4] / 10 - cy) : row[8] / (row[4] / 20), cy];
    return fromTable(r2, family, type);
  }
  function unequalAngle(a, b, t) {
    var A1 = a * t, A2 = (b - t) * t, A = A1 + A2;
    var cx = (A1 * t / 2 + A2 * (t + (b - t) / 2)) / A;     // from back of long leg (along short leg)
    var cyv = (A1 * a / 2 + A2 * t / 2) / A;               // from back of short leg (along long leg)
    var Ixx = t * a * a * a / 12 + A1 * Math.pow(a / 2 - cyv, 2) + (b - t) * t * t * t / 12 + A2 * Math.pow(t / 2 - cyv, 2);
    var Iyy = a * t * t * t / 12 + A1 * Math.pow(t / 2 - cx, 2) + t * Math.pow(b - t, 3) / 12 + A2 * Math.pow(t + (b - t) / 2 - cx, 2);
    var Ixy = A1 * (t / 2 - cx) * (a / 2 - cyv) + A2 * (t + (b - t) / 2 - cx) * (t / 2 - cyv);
    var m = (Ixx + Iyy) / 2, d = Math.sqrt(Math.pow((Ixx - Iyy) / 2, 2) + Ixy * Ixy);
    var s = { name: 'ISA ' + a + 'x' + b + 'x' + t, family: 'ISUA', type: 'L', unequal: true, h: a, b: b, tf: t, tw: t, t: t, A: A, w: r1(wOf(A)),
      Iz: Ixx, Iy: Iyy, Iu: m + d, Iv: m - d, cy: cyv, cx: cx, Zez: Ixx / (a - cyv), Zey: Iyy / (b - cx), It: (a + b - t) * Math.pow(t, 3) / 3,
      tanAlpha: Math.tan(0.5 * Math.atan2(2 * Ixy, Iyy - Ixx)) };
    s.Zpz = 1.5 * s.Zez; s.Zpy = 1.5 * s.Zey; s.rz = Math.sqrt(Ixx / A); s.ry = Math.sqrt(Iyy / A); s.rmin = Math.sqrt(s.Iv / A); s.ru = Math.sqrt(s.Iu / A);
    s.perim = 2 * (a + b);
    return s;
  }

  function rhs(B, H, t, fam) {
    var bi = B - 2 * t, hi = H - 2 * t;
    var A = B * H - bi * hi;
    var Iz = (B * Math.pow(H, 3) - bi * Math.pow(hi, 3)) / 12;
    var Iy = (H * Math.pow(B, 3) - hi * Math.pow(bi, 3)) / 12;
    var name = fam + ' ' + H + 'x' + B + 'x' + t;
    var s = {
      name: name, family: fam, type: 'HOLLOW', h: H, b: B, tf: t, tw: t, t: t, A: A, w: r1(wOf(A)),
      Iz: Iz, Iy: Iy, Zez: 2 * Iz / H, Zey: 2 * Iy / B,
      Zpz: B * H * H / 4 - bi * hi * hi / 4, Zpy: H * B * B / 4 - hi * bi * bi / 4,
      It: 2 * t * Math.pow(B - t, 2) * Math.pow(H - t, 2) / (B + H - 2 * t), closed: true
    };
    s.rz = Math.sqrt(Iz / A); s.ry = Math.sqrt(Iy / A); s.rmin = Math.min(s.rz, s.ry);
    s.perim = 2 * (B + H);
    return s;
  }

  function chs(D, t) {
    var di = D - 2 * t, A = Math.PI / 4 * (D * D - di * di);
    var I = Math.PI / 64 * (Math.pow(D, 4) - Math.pow(di, 4));
    var s = {
      name: 'CHS ' + D + 'x' + t, family: 'CHS', type: 'HOLLOW', h: D, b: D, tf: t, tw: t, t: t,
      A: A, w: r1(wOf(A)), Iz: I, Iy: I, Zez: 2 * I / D, Zey: 2 * I / D,
      Zpz: (Math.pow(D, 3) - Math.pow(di, 3)) / 6, It: 2 * I, closed: true
    };
    s.Zpy = s.Zpz; s.rz = Math.sqrt(I / A); s.ry = s.rz; s.rmin = s.rz; s.perim = Math.PI * D;
    return s;
  }

  function coldFormed(h, b, c, t, kind) {
    // centre-line thin-walled model
    var hc = h - t, bc = b - t, cc = c - t / 2;
    var A = t * (hc + 2 * bc + 2 * cc);
    var Iz = t * Math.pow(hc, 3) / 12 + 2 * bc * t * Math.pow(hc / 2, 2) +
      2 * (t * Math.pow(cc, 3) / 12 + cc * t * Math.pow(hc / 2 - cc / 2, 2));
    var Iy;
    if (kind === 'C') {
      var xc = (2 * bc * t * bc / 2 + 2 * cc * t * bc) / A; // from web
      Iy = hc * t * xc * xc + 2 * (t * Math.pow(bc, 3) / 12 + bc * t * Math.pow(bc / 2 - xc, 2)) +
        2 * cc * t * Math.pow(bc - xc, 2);
    } else { // Z: flanges on opposite sides of web, centroid at web
      Iy = 2 * (t * Math.pow(bc, 3) / 12 + bc * t * Math.pow(bc / 2, 2)) + 2 * cc * t * bc * bc;
    }
    var fam = kind === 'C' ? 'CF-C' : 'CF-Z';
    var s = {
      name: (kind === 'C' ? 'C ' : 'Z ') + h + 'x' + b + 'x' + c + 'x' + t, family: fam, type: 'CF',
      h: h, b: b, lip: c, tf: t, tw: t, t: t, A: A, w: r1(wOf(A)), Iz: Iz, Iy: Iy,
      Zez: Iz / (h / 2), Zey: Iy / b, It: A * t * t / 3, coldFormed: true
    };
    s.Zpz = s.Zez; s.Zpy = s.Zey; // elastic only for cold-formed (IS 801)
    s.rz = Math.sqrt(Iz / A); s.ry = Math.sqrt(Iy / A); s.rmin = s.ry;
    s.Iw = Iy * hc * hc / 4; s.perim = 2 * (h + 2 * b + 2 * c);
    return s;
  }

  function rod(d) {
    var A = Math.PI * d * d / 4;
    return { name: 'ROD ' + d + ' dia', family: 'ROD', type: 'ROD', h: d, b: d, d: d, A: A,
      w: r1(wOf(A)), Iz: Math.PI * Math.pow(d, 4) / 64, Iy: Math.PI * Math.pow(d, 4) / 64,
      rmin: d / 4, rz: d / 4, ry: d / 4, perim: Math.PI * d, tf: d, tw: d };
  }

  // IS 12778:2004 parallel-flange sections (NPB ≈ IPE, WPB ≈ HE A): h, b, tw, tf, r
  var NPB = [[100,55,4.1,5.7,7],[120,64,4.4,6.3,7],[140,73,4.7,6.9,7],[160,82,5.0,7.4,9],[180,91,5.3,8.0,9],[200,100,5.6,8.5,12],[220,110,5.9,9.2,12],
    [240,120,6.2,9.8,15],[270,135,6.6,10.2,15],[300,150,7.1,10.7,15],[330,160,7.5,11.5,18],[360,170,8.0,12.7,18],[400,180,8.6,13.5,21],[450,190,9.4,14.6,21],
    [500,200,10.2,16.0,21],[550,210,11.1,17.2,24],[600,220,12.0,19.0,24]];
  var WPB = [[96,100,5,8,12],[114,120,5,8,12],[133,140,5.5,8.5,12],[152,160,6,9,15],[171,180,6,9.5,15],[190,200,6.5,10,18],[210,220,7,11,18],[230,240,7.5,12,21],
    [250,260,7.5,12.5,24],[270,280,8,13,24],[290,300,8.5,14,27],[310,300,9,15.5,27],[330,300,9.5,16.5,27],[350,300,10,17.5,27],[390,300,11,19,27],[440,300,11.5,21,27],[490,300,12,23,27],[590,300,13,25,27]];
  function parallel(r, fam) {
    var h = r[0], b = r[1], tw = r[2], tf = r[3], rr = r[4], hw = h - 2 * tf, fil = (4 - Math.PI) * rr * rr;
    var A = 2 * b * tf + hw * tw + fil;
    var Iz = (b * Math.pow(h, 3) - (b - tw) * Math.pow(hw, 3)) / 12 + fil * Math.pow(hw / 2 - 0.2234 * rr, 2);
    var Iy = 2 * tf * Math.pow(b, 3) / 12 + hw * Math.pow(tw, 3) / 12 + fil * Math.pow(tw / 2 + 0.2234 * rr, 2);
    var w = A * STEEL_DENSITY / 1e6;
    var s = { name: fam + ' ' + h + 'x' + b + 'x' + (Math.round(w * 10) / 10), family: fam, type: 'I', rolled: true, h: h, b: b, tf: tf, tw: tw, A: A, w: r1(w),
      Iz: Iz, Iy: Iy, Zez: 2 * Iz / h, Zey: 2 * Iy / b, Zpz: b * tf * (h - tf) + tw * hw * hw / 4 + fil * (hw / 2 - 0.2234 * rr), Zpy: tf * b * b / 2 + hw * tw * tw / 4,
      It: (2 * b * Math.pow(tf, 3) + hw * Math.pow(tw, 3)) / 3 };
    s.Iw = Iy * Math.pow(h - tf, 2) / 4; s.rz = Math.sqrt(Iz / A); s.ry = Math.sqrt(Iy / A); s.rmin = s.ry; s.perim = 2 * h + 4 * b - 2 * tw;
    return s;
  }
  var LIB = [];
  ISMB.forEach(function (r) { LIB.push(fromTable(r, 'ISMB', 'I')); });
  ISWB.forEach(function (r) { LIB.push(fromTable(r, 'ISWB', 'I')); });
  ISHB.forEach(function (r) { LIB.push(fromTable(r, 'ISHB', 'I')); });
  ISMC.forEach(function (r) { LIB.push(fromTable(r, 'ISMC', 'C')); });
  ISLB.forEach(function (r) { LIB.push(fromTableI(r, 'ISLB', 'I')); });
  ISJB.forEach(function (r) { LIB.push(fromTableI(r, 'ISJB', 'I')); });
  ISLC.forEach(function (r) { LIB.push(fromTableI(r, 'ISLC', 'C')); });
  ISJC.forEach(function (r) { LIB.push(fromTableI(r, 'ISJC', 'C')); });
  NPB.forEach(function (r) { LIB.push(parallel(r, 'NPB')); });
  WPB.forEach(function (r) { LIB.push(parallel(r, 'WPB')); });
  ISA.forEach(function (r) { LIB.push(angle(r[0], r[1])); });
  ISUA.forEach(function (r) { LIB.push(unequalAngle(r[0], r[1], r[2])); });
  SHS.forEach(function (r) { LIB.push(rhs(r[0], r[1], r[2], 'SHS')); });
  RHS.forEach(function (r) { LIB.push(rhs(r[1], r[0], r[2], 'RHS')); });
  CHS.forEach(function (r) { LIB.push(chs(r[0], r[1])); });
  CFS.forEach(function (r) { LIB.push(coldFormed(r[0], r[1], r[2], r[3], 'Z')); });
  CFS.forEach(function (r) { LIB.push(coldFormed(r[0], r[1], r[2], r[3], 'C')); });
  RODS.forEach(function (d) { LIB.push(rod(d)); });

  // Double angles back-to-back (truss members), gap = gusset thickness 10 mm.
  // z-z: in the plane of the truss (legs vertical), y-y: out of plane.
  function doubleAngle(a, t, gap) {
    var L1 = angle(a, t), A = 2 * L1.A, c = L1.cy;
    var Iz = 2 * L1.Iz, Iy = 2 * (L1.Iy + L1.A * Math.pow(c + gap / 2, 2));
    var s = { name: '2-ISA ' + a + 'x' + a + 'x' + t, family: '2ISA', type: '2L', h: a, b: 2 * a + gap, leg: a, gap: gap,
      tf: t, tw: t, t: t, A: A, w: r1(2 * L1.w), Iz: Iz, Iy: Iy, Zez: Iz / (a - c), Zey: Iy / (a + gap / 2),
      single: L1, cy: c };
    s.Zpz = 1.5 * s.Zez; s.Zpy = 1.5 * s.Zey;
    s.rz = Math.sqrt(Iz / A); s.ry = Math.sqrt(Iy / A); s.rmin = Math.min(s.rz, s.ry);
    s.rv1 = L1.rmin; s.perim = 8 * a;
    return s;
  }
  ISA.forEach(function (r) { if (r[0] >= 35) LIB.push(doubleAngle(r[0], r[1], 10)); });

  /** Welded built-up I-section from plates (PEB members). d = overall depth */
  function builtUp(d, bf, tf, tw) {
    var hw = d - 2 * tf, A = 2 * bf * tf + hw * tw;
    var Iz = (bf * Math.pow(d, 3) - (bf - tw) * Math.pow(hw, 3)) / 12;
    var Iy = 2 * tf * Math.pow(bf, 3) / 12 + hw * Math.pow(tw, 3) / 12;
    var s = { name: 'BU ' + Math.round(d) + 'x' + bf + 'x' + tf + '/' + tw, family: 'BU', type: 'I', welded: true,
      h: d, b: bf, tf: tf, tw: tw, A: A, w: r1(wOf(A)), Iz: Iz, Iy: Iy, Zez: 2 * Iz / d, Zey: 2 * Iy / bf,
      Zpz: bf * tf * (d - tf) + tw * hw * hw / 4, Zpy: tf * bf * bf / 2 + hw * tw * tw / 4,
      It: (2 * bf * Math.pow(tf, 3) + hw * Math.pow(tw, 3)) / 3 };
    s.Iw = Iy * Math.pow(d - tf, 2) / 4; s.rz = Math.sqrt(Iz / A); s.ry = Math.sqrt(Iy / A); s.rmin = s.ry;
    s.perim = 2 * d + 4 * bf - 2 * tw;
    return s;
  }

  var FAMILIES = [
    { id: 'ISMB', label: 'ISMB – Medium weight beams', code: 'IS 808:2021' },
    { id: 'ISWB', label: 'ISWB – Wide flange beams', code: 'IS 808:2021' },
    { id: 'ISHB', label: 'ISHB – Column sections', code: 'IS 808:2021' },
    { id: 'ISMC', label: 'ISMC – Channels', code: 'IS 808:2021' },
    { id: 'NPB', label: 'NPB – Parallel-flange beams', code: 'IS 12778:2004' },
    { id: 'WPB', label: 'WPB – Parallel-flange columns', code: 'IS 12778:2004' },
    { id: 'ISLB', label: 'ISLB – Light beams', code: 'IS 808:2021' },
    { id: 'ISJB', label: 'ISJB – Junior beams', code: 'IS 808:2021' },
    { id: 'ISLC', label: 'ISLC – Light channels', code: 'IS 808:2021' },
    { id: 'ISJC', label: 'ISJC – Junior channels', code: 'IS 808:2021' },
    { id: 'ISA', label: 'ISA – Equal angles', code: 'IS 808:2021' },
    { id: 'ISUA', label: 'ISA – Unequal angles', code: 'IS 808:2021' },
    { id: 'SHS', label: 'SHS – Square hollow', code: 'IS 4923:2017' },
    { id: 'RHS', label: 'RHS – Rectangular hollow', code: 'IS 4923:2017' },
    { id: 'CHS', label: 'CHS – Pipes', code: 'IS 1161 / IS 806' },
    { id: 'CF-Z', label: 'Z purlins (cold-formed)', code: 'IS 811 / IS 801:1975' },
    { id: 'CF-C', label: 'C purlins (cold-formed)', code: 'IS 811 / IS 801:1975' },
    { id: '2ISA', label: '2-ISA – Double angles back-to-back (trusses)', code: 'IS 808:2021' },
    { id: 'ROD', label: 'Round bars (bracing / sag rods)', code: 'IS 2062 / IS 1367' }
  ];

  // IS 2062 grades: yield stress depends on thickness
  var GRADES = {
    E250: { fu: 410, fy: [[20, 250], [40, 240], [999, 230]] },
    E300: { fu: 440, fy: [[20, 300], [40, 290], [999, 280]] },
    E350: { fu: 490, fy: [[20, 350], [40, 330], [999, 320]] },
    E410: { fu: 540, fy: [[20, 410], [40, 390], [999, 380]] },
    E450: { fu: 570, fy: [[20, 450], [40, 430], [999, 420]] }
  };
  function fyOf(grade, t) {
    var g = GRADES[grade] || GRADES.E250;
    for (var i = 0; i < g.fy.length; i++) if (t <= g.fy[i][0]) return g.fy[i][1];
    return g.fy[g.fy.length - 1][1];
  }
  function fuOf(grade) { return (GRADES[grade] || GRADES.E250).fu; }

  function parseBU(n) { var m = /^BU (\d+)x(\d+)x(\d+)\/(\d+)/.exec(n); return m ? builtUp(+m[1], +m[2], +m[3], +m[4]) : undefined; }
  /** Cross-section outline in profile coordinates (IFC convention): bounding box centred on the origin,
   *  x = flange width b, y = depth h. Channels have the web at −x (toes +x); angles have the heel at
   *  (−b/2, −h/2) with legs along +x and +y; double angles are back-to-back with the gap at x = 0 and
   *  horizontal legs at −y (⊥⊥). Returns { polys: [[x,y]…], holes: […], cx, cy (centroid), kind }. */
  function outline(s) {
    var h = s.h || s.d || 50, b = s.b || h, tf = s.tf || s.t || 3, tw = s.tw || s.t || 3, t = s.t || tf, P = [], Hh = [], X = b / 2, Y = h / 2;
    var circ = function (r, n) { var o = []; for (var i = 0; i < n; i++) o.push([r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)]); return o; };
    var rect = function (x0, y0, x1, y1) { return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; };
    var kind = s.type === 'HOLLOW' ? (s.family === 'CHS' ? 'CHS' : 'SHS') : s.type;
    if (s.type === 'I') P.push([[-X, -Y], [X, -Y], [X, -Y + tf], [tw / 2, -Y + tf], [tw / 2, Y - tf], [X, Y - tf], [X, Y], [-X, Y], [-X, Y - tf], [-tw / 2, Y - tf], [-tw / 2, -Y + tf], [-X, -Y + tf]]);
    else if (s.type === 'C') P.push([[-X, -Y], [X, -Y], [X, -Y + tf], [-X + tw, -Y + tf], [-X + tw, Y - tf], [X, Y - tf], [X, Y], [-X, Y]]);
    else if (s.type === 'L') P.push([[-X, -Y], [X, -Y], [X, -Y + t], [-X + t, -Y + t], [-X + t, Y], [-X, Y]]);
    else if (s.type === '2L') { var g = s.gap || 10; P.push([[-X, -Y], [-g / 2, -Y], [-g / 2, Y], [-g / 2 - t, Y], [-g / 2 - t, -Y + t], [-X, -Y + t]]); P.push([[X, -Y], [X, -Y + t], [g / 2 + t, -Y + t], [g / 2 + t, Y], [g / 2, Y], [g / 2, -Y]]); }
    else if (s.type === 'ROD') P.push(circ(h / 2, 16));
    else if (kind === 'CHS') { P.push(circ(h / 2, 20)); Hh.push(circ(h / 2 - t, 20)); }
    else if (kind === 'SHS') { P.push(rect(-X, -Y, X, Y)); Hh.push(rect(-X + t, -Y + t, X - t, Y - t)); }
    else if (s.type === 'CF') {
      var lip = s.lip || 15;
      if (/Z/.test(s.family || '')) { P.push(rect(-t / 2, -Y, t / 2, Y)); P.push(rect(-t / 2, Y - t, X, Y)); P.push(rect(-X, -Y, t / 2, -Y + t)); P.push(rect(X - t, Y - lip, X, Y)); P.push(rect(-X, -Y, -X + t, -Y + lip)); }
      else { P.push(rect(-X, -Y, -X + t, Y)); P.push(rect(-X, Y - t, X, Y)); P.push(rect(-X, -Y, X, -Y + t)); P.push(rect(X - t, Y - lip, X, Y)); P.push(rect(X - t, -Y, X, -Y + lip)); }
    }
    else P.push(rect(-X, -Y, X, Y));
    var A = 0, Sx = 0, Sy = 0;
    var acc = function (pl, sg) { for (var i = 0; i < pl.length; i++) { var p = pl[i], q = pl[(i + 1) % pl.length], c = p[0] * q[1] - q[0] * p[1]; A += sg * c / 2; Sx += sg * (p[0] + q[0]) * c / 6; Sy += sg * (p[1] + q[1]) * c / 6; } };
    P.forEach(function (pl) { acc(pl, 1); }); Hh.forEach(function (pl) { acc(pl, -1); });
    return { polys: P, holes: Hh, cx: A ? Sx / A : 0, cy: A ? Sy / A : 0, kind: kind, h: h, b: b };
  }
  var BY_NAME = {};
  LIB.forEach(function (s) { BY_NAME[s.name] = s; });

  var api = {
    LIB: LIB, FAMILIES: FAMILIES, GRADES: GRADES, BY_NAME: BY_NAME,
    get: function (n) { return BY_NAME[n] || (n && n.indexOf('BU ') === 0 ? parseBU(n) : undefined); },
    builtUp: builtUp, outline: outline,
    fyOf: fyOf, fuOf: fuOf, STEEL_DENSITY: STEEL_DENSITY,
    PLATES: [5, 6, 8, 10, 12, 16, 20, 25, 28, 32, 36, 40],
    BOLT_DIAS: [12, 16, 20, 24, 27, 30, 36]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sections = api;
})(this);
