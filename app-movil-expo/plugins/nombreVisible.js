// Nombre que ve el cliente bajo el icono, con tilde: «Lavadero Sepúlveda».
//
// expo.name va sin tilde porque de él sale el nombre del proyecto de Xcode, y el servidor de
// EAS Build lo convierte distinto que Expo («LavaderoSeplveda» frente a «LavaderoSepulveda»):
// no encontraba el target al firmar y la compilación de iOS fallaba.
const { withInfoPlist, withStringsXml, AndroidConfig } = require('expo/config-plugins');

module.exports = function nombreVisible(config, { nombre }) {
  config = withInfoPlist(config, (c) => {
    c.modResults.CFBundleDisplayName = nombre;
    return c;
  });
  return withStringsXml(config, (c) => {
    c.modResults = AndroidConfig.Strings.setStringItem(
      [AndroidConfig.Resources.buildResourceItem({ name: 'app_name', value: nombre })],
      c.modResults,
    );
    return c;
  });
};
