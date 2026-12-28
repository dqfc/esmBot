# Fallbacks for systems whose packages are missing or too old, such as Ubuntu 20.04.
# Everything here is downloaded into the build folder; nothing is installed on the system.

set(BUNDLED_VIPS_VERSION 8.18.8)
set(BUNDLED_VIPS_PACKAGE 1.3.5)
set(BUNDLED_VIPS_HASH_dev b9c7f4165ae1bc2ce873737d74ca8f8dac72893bcf0dc7e4636fe1bdcef0c9bb)
set(BUNDLED_VIPS_HASH_linux-x64 608d489355053a22215a3f6cf0f5741f907c3b5ff38b7fb5c9f4e84e8298e008)
set(BUNDLED_VIPS_HASH_linux-arm64 f84ec2e063e030d8aaa223f6461b01788544a8aac4b989d7e33b0c6e3797bc1b)

# The prebuilt libvips made for the sharp library. It needs glibc 2.28 or later.
# Defines the bundled_vips target, or sets BUNDLED_VIPS_PLATFORM to nothing if there's no build for this system.
macro(add_bundled_vips)
  set(BUNDLED_VIPS_PLATFORM "")
  if (CMAKE_SYSTEM_NAME STREQUAL "Linux" AND NOT EXISTS "/etc/alpine-release")
    if (CMAKE_SYSTEM_PROCESSOR MATCHES "^(x86_64|amd64|AMD64)$")
      set(BUNDLED_VIPS_PLATFORM linux-x64)
    elseif (CMAKE_SYSTEM_PROCESSOR MATCHES "^(aarch64|arm64)$")
      set(BUNDLED_VIPS_PLATFORM linux-arm64)
    endif()
  endif()

  if (BUNDLED_VIPS_PLATFORM)
    set(NPM_URL https://registry.npmjs.org/@img)
    FetchContent_Declare(vips_headers
      URL ${NPM_URL}/sharp-libvips-dev/-/sharp-libvips-dev-${BUNDLED_VIPS_PACKAGE}.tgz
      URL_HASH SHA256=${BUNDLED_VIPS_HASH_dev})
    FetchContent_Declare(vips_library
      URL ${NPM_URL}/sharp-libvips-${BUNDLED_VIPS_PLATFORM}/-/sharp-libvips-${BUNDLED_VIPS_PLATFORM}-${BUNDLED_VIPS_PACKAGE}.tgz
      URL_HASH SHA256=${BUNDLED_VIPS_HASH_${BUNDLED_VIPS_PLATFORM}})
    FetchContent_MakeAvailable(vips_headers vips_library)

    set(BUNDLED_VIPS_FILE ${vips_library_SOURCE_DIR}/lib/libvips-cpp.so.${BUNDLED_VIPS_VERSION})
    add_library(bundled_vips SHARED IMPORTED GLOBAL)
    set_target_properties(bundled_vips PROPERTIES
      IMPORTED_LOCATION ${BUNDLED_VIPS_FILE}
      INTERFACE_INCLUDE_DIRECTORIES "${vips_headers_SOURCE_DIR}/include;${vips_headers_SOURCE_DIR}/include/glib-2.0;${vips_library_SOURCE_DIR}/lib/glib-2.0/include")
  endif()
endmacro()

# liblqr is built against the copy of GLib inside the bundled libvips, so that there's only one GLib in the process.
macro(add_bundled_lqr)
  FetchContent_Declare(liblqr
    GIT_REPOSITORY https://github.com/carlobaldassi/liblqr
    GIT_TAG 0b62a476f98d4d9e960b23abf1327a387cf0f525)
  FetchContent_MakeAvailable(liblqr)
  file(GLOB LQR_SOURCES ${liblqr_SOURCE_DIR}/lqr/*.c)
  add_library(bundled_lqr STATIC ${LQR_SOURCES})
  set_target_properties(bundled_lqr PROPERTIES POSITION_INDEPENDENT_CODE ON)
  target_compile_options(bundled_lqr PRIVATE -w)
  target_include_directories(bundled_lqr PUBLIC ${liblqr_SOURCE_DIR} ${liblqr_SOURCE_DIR}/lqr)
  target_link_libraries(bundled_lqr PUBLIC bundled_vips)
endmacro()

macro(add_bundled_zxing)
  # This is the source package for Python, as the Git repository has hundreds of megabytes of test images.
  # Only the core folder is built, which is the same in both.
  FetchContent_Declare(zxing
    URL https://files.pythonhosted.org/packages/d9/f2/b781bf6119abe665069777e3c0f154752cf924fe8a55fca027243abbc555/zxing_cpp-2.3.0.tar.gz
    URL_HASH SHA256=3babedb67a4c15c9de2c2b4c42d70af83a6c85780c1b2d9803ac64c6ae69f14e)
  FetchContent_GetProperties(zxing)
  if (NOT zxing_POPULATED)
    if (POLICY CMP0169)
      cmake_policy(SET CMP0169 OLD)
    endif()
    FetchContent_Populate(zxing)
    set(ZXING_READERS ON)
    set(ZXING_WRITERS ON)
    add_subdirectory(${zxing_SOURCE_DIR}/core ${zxing_BINARY_DIR} EXCLUDE_FROM_ALL)
  endif()
  set_target_properties(ZXing PROPERTIES POSITION_INDEPENDENT_CODE ON)
  # The headers are only in a ZXing folder once installed, and that's how they're included.
  file(MAKE_DIRECTORY ${CMAKE_BINARY_DIR}/zxing-include)
  file(CREATE_LINK ${zxing_SOURCE_DIR}/core/src ${CMAKE_BINARY_DIR}/zxing-include/ZXing SYMBOLIC)
endmacro()
