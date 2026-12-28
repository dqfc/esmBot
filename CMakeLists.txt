cmake_minimum_required(VERSION 3.16...3.31)
project(esmbmedia)

include(FindPkgConfig)
include(FetchContent)
include(cmake/Bundled.cmake)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

set(SOURCE_FILES natives/common/gif.cc natives/common/riff.cc)

set(IMAGE_SOURCE_FILES natives/image/common.cc
  natives/image/blur.cc
  natives/image/bounce.cc
  natives/image/caption.cc
  natives/image/caption2.cc
  natives/image/circle.cc
  natives/image/colors.cc
  natives/image/convert.cc
  natives/image/crop.cc
  natives/image/deepfry.cc
  natives/image/distort.cc
  natives/image/fade.cc
  natives/image/flag.cc
  natives/image/flip.cc
  natives/image/freeze.cc
  natives/image/gamexplain.cc
  natives/image/globe.cc
  natives/image/homebrew.cc
  natives/image/invert.cc
  natives/image/jpeg.cc
  natives/image/jumble.cc
  natives/image/meme.cc
  natives/image/mirror.cc
  natives/image/motivate.cc
  natives/image/reddit.cc
  natives/image/resize.cc
  natives/image/reverse.cc
  natives/image/scott.cc
  natives/image/slide.cc
  natives/image/snapchat.cc
  natives/image/sonic.cc
  natives/image/speed.cc
  natives/image/spin.cc
  natives/image/spotify.cc
  natives/image/squish.cc
  natives/image/swirl.cc
  natives/image/tile.cc
  natives/image/uncanny.cc
  natives/image/uncaption.cc
  natives/image/wall.cc
  natives/image/watermark.cc
  natives/image/whisper.cc)

option(WITH_LQR "Build with liblqr, enables the magik command" ON)
option(WITH_ZXING "Build with zxing-cpp, enables the qr command" ON)
option(WITH_BACKWARD "Build with backward-cpp, prints a backtrace on crash/abort" ON)

option(BUNDLED_VIPS "Use a downloaded copy of libvips even if the system has one" OFF)

option(WITH_CLI "Build the CLI interface" OFF)

if (WITH_LQR)
  list(APPEND IMAGE_SOURCE_FILES natives/image/magik.cc)
endif()

if (WITH_ZXING)
  list(APPEND IMAGE_SOURCE_FILES natives/image/qr.cc)
endif()

list(APPEND SOURCE_FILES "${IMAGE_SOURCE_FILES}")

if (CMAKE_JS_VERSION)
  add_library(${PROJECT_NAME} SHARED ${SOURCE_FILES} ${CMAKE_JS_SRC} natives/node/media.cc natives/node/worker.cc)
  set_target_properties(${PROJECT_NAME} PROPERTIES PREFIX "" SUFFIX ".node")
  target_include_directories(${PROJECT_NAME} PRIVATE ${CMAKE_JS_INC})
  target_link_libraries(${PROJECT_NAME} PRIVATE ${CMAKE_JS_LIB})
else()
  add_library(${PROJECT_NAME} SHARED ${SOURCE_FILES} natives/generic/media.cc)
endif()

target_compile_features(${PROJECT_NAME} PRIVATE cxx_std_17)

if(MSVC) # todo: change flags for more parity with GCC/clang, I don't know much about MSVC so pull requests are open
  set(CMAKE_CXX_FLAGS "/Wall /EHsc /GS")
  set(CMAKE_CXX_FLAGS_DEBUG "/Zi")
  set(CMAKE_CXX_FLAGS_RELEASE "/Ox")
  set(CMAKE_WINDOWS_EXPORT_ALL_SYMBOLS ON)
  set(BUILD_SHARED_LIBS TRUE)
else()
  set(CMAKE_CXX_FLAGS "-Wall -Wextra -Werror=format-security -Wno-cast-function-type -fexceptions -D_GLIBCXX_ASSERTIONS -fstack-clash-protection -pedantic")
  set(CMAKE_CXX_FLAGS_DEBUG "-g")
  set(CMAKE_CXX_FLAGS_RELEASE "-O2")
endif()

if (NOT BUNDLED_VIPS)
  # 8.13 is the first version that can block untrusted image formats.
  pkg_check_modules(VIPS vips-cpp>=8.13)
endif()
if (NOT VIPS_FOUND)
  add_bundled_vips()
  if (NOT BUNDLED_VIPS_PLATFORM)
    message(FATAL_ERROR "libvips 8.13 or later is required")
  endif()
  message(STATUS "Using a downloaded copy of libvips")
endif()

if (WITH_LQR AND BUNDLED_VIPS_PLATFORM)
  add_bundled_lqr()
  add_definitions(-DLQR_ENABLED)
  target_link_libraries(${PROJECT_NAME} PUBLIC bundled_lqr)
elseif (WITH_LQR)
  pkg_check_modules(LQR lqr-1)
  if (LQR_FOUND)
    add_definitions(-DLQR_ENABLED)
    include_directories(${LQR_INCLUDE_DIRS})
    target_link_libraries(${PROJECT_NAME} PUBLIC ${LQR_LINK_LIBRARIES})
  else()
    message(STATUS "liblqr not found, the magik command will be unavailable")
  endif()
endif()

if (WITH_ZXING)
  find_package(ZXing QUIET)
  if (NOT ZXing_FOUND)
    message(STATUS "zxing-cpp not found, building a downloaded copy")
    add_bundled_zxing()
    target_include_directories(${PROJECT_NAME} PUBLIC ${CMAKE_BINARY_DIR}/zxing-include)
  endif()
  add_definitions(-DZXING_ENABLED)
  target_link_libraries(${PROJECT_NAME} PUBLIC ZXing::ZXing)
endif()

if (WITH_BACKWARD)
  FetchContent_Declare(backward GIT_REPOSITORY https://github.com/bombela/backward-cpp)
  FetchContent_MakeAvailable(backward)
  add_definitions(-DWITH_BACKWARD)
  target_link_libraries(${PROJECT_NAME} PUBLIC Backward::Interface)
endif()

if (BUNDLED_VIPS_PLATFORM)
  # Fontconfig is inside the bundled libvips and can't be called from outside, see LoadFonts.
  add_definitions(-DBUNDLED_VIPS)
  target_link_libraries(${PROJECT_NAME} PUBLIC bundled_vips)
  # The library has to sit next to ours to be found when the bot runs.
  set_target_properties(${PROJECT_NAME} PROPERTIES BUILD_RPATH "$ORIGIN" INSTALL_RPATH "$ORIGIN" BUILD_WITH_INSTALL_RPATH ON)
  add_custom_command(TARGET ${PROJECT_NAME} POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E copy_if_different ${BUNDLED_VIPS_FILE} $<TARGET_FILE_DIR:${PROJECT_NAME}>)
else()
  find_package(Fontconfig REQUIRED)
  target_include_directories(${PROJECT_NAME} PUBLIC ${Fontconfig_INCLUDE_DIRS} ${VIPS_INCLUDE_DIRS})
  target_link_directories(${PROJECT_NAME} PUBLIC ${VIPS_LIBRARY_DIRS})
  target_link_libraries(${PROJECT_NAME} PUBLIC ${Fontconfig_LIBRARIES} ${VIPS_LDFLAGS})
endif()

# string(JSON) needs CMake 3.19
file(STRINGS "${CMAKE_CURRENT_SOURCE_DIR}/package.json" ESMB_VERSION REGEX "^  \"version\":")
string(REGEX REPLACE ".*\"version\": *\"([^\"]+)\".*" "\\1" ESMB_VERSION "${ESMB_VERSION}")
add_definitions("-DESMB_VERSION=\"${ESMB_VERSION}\"")

if (NOT CMAKE_JS_VERSION)
  set(CMAKE_POSITION_INDEPENDENT_CODE ON)

  if (WITH_CLI)
    add_executable(esmb-cli natives/cli/cli.cc)
    target_compile_features(esmb-cli PRIVATE cxx_std_17)
    add_dependencies(esmb-cli ${PROJECT_NAME})
    target_link_libraries(esmb-cli PRIVATE ${PROJECT_NAME})

    if (WITH_BACKWARD)
      target_link_libraries(esmb-cli PRIVATE Backward::Interface)
    endif()
  endif()
endif()

if(MSVC AND CMAKE_JS_NODELIB_DEF AND CMAKE_JS_NODELIB_TARGET AND CMAKE_JS_VERSION)
  # Generate node.lib
  execute_process(COMMAND ${CMAKE_AR} /def:${CMAKE_JS_NODELIB_DEF} /out:${CMAKE_JS_NODELIB_TARGET} ${CMAKE_STATIC_LINKER_FLAGS})
endif()
