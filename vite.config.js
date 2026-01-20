const { resolve } = require("path");
const react = require("@vitejs/plugin-react");

module.exports = {
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        mechanics: resolve(__dirname, "mechanics.html"),
        memorial: resolve(__dirname, "memorial/index.html"),
      },
    },
  },
};
