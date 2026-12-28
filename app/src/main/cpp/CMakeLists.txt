# audio pass's native half (direct usb driver & aaudio exclusive output) + native libFLAC 1.5.0 decoder
cmake_minimum_required(VERSION 3.22.1)
project(mochypass LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_library(mochypass SHARED usb_pass.cpp exclusive_pass.cpp)
target_compile_options(mochypass PRIVATE -O2 -Wall -fvisibility=hidden)
# aaudio is opened at runtime, so only the log and the loader are linked; that keeps the library loadable on android 7
target_link_libraries(mochypass log dl)
# 16 kb pages on android 15 phones need the segments aligned to them
target_link_options(mochypass PRIVATE "-Wl,-z,max-page-size=16384")

# libflac 1.5.0 decoder (third_party/flac, BSD-3-Clause) behind mochy's frame decoder for bit-exact 16/24-bit integer PCM
file(GLOB FLAC_SOURCES CONFIGURE_DEPENDS third_party/flac/src/libFLAC/*.c)
add_library(flac_decoder STATIC ${FLAC_SOURCES})
target_include_directories(flac_decoder PUBLIC third_party/flac/include PRIVATE third_party/flac/src/libFLAC/include third_party/flac/android)
target_compile_definitions(flac_decoder PUBLIC FLAC__NO_DLL PRIVATE HAVE_CONFIG_H FLAC__NO_ASM)
target_compile_options(flac_decoder PRIVATE -std=gnu11 -O2 -w -fPIC -fvisibility=hidden)

add_library(mochyflac SHARED flac/flac_frames.cpp flac/flac_jni.cpp)
target_compile_options(mochyflac PRIVATE -O2 -Wall -fvisibility=hidden)
target_link_libraries(mochyflac flac_decoder)
target_link_options(mochyflac PRIVATE "-Wl,-z,max-page-size=16384")
